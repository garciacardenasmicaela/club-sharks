import { Injectable, Injector, inject, runInInjectionContext } from '@angular/core';
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { TIER_INICIAL } from '../config/club-rules';
import { AppUser, RegistroData, TierId, UserRole } from '../models/user.model';

/** Alta hecha desde caja: no hay contraseña porque el socio todavía no eligió una. */
export type AltaEnCajaData = Omit<RegistroData, 'password'>;

export interface Disponibilidad {
  dniDisponible?: boolean;
  emailDisponible?: boolean;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);
  private readonly injector = inject(Injector);

  private col() {
    return collection(this.firestore, 'users');
  }

  private ref(uid: string) {
    return doc(this.firestore, 'users', uid);
  }

  /**
   * Crea la ficha del socio con los contadores en cero y el nivel inicial.
   * El uid viene de Firebase Auth, así la ficha y la credencial comparten identidad.
   *
   * Junto con la ficha se reserva el DNI en `dniIndex`, usando el DNI como id del
   * documento. Es lo que garantiza que no haya dos socios con el mismo: una consulta
   * previa dejaría lugar a que dos altas simultáneas pasen las dos.
   */
  async crearFicha(
    uid: string,
    datos: AltaEnCajaData,
    opciones: { role?: UserRole; altaEnCaja?: boolean } = {},
  ): Promise<AppUser> {
    const dni = datos.dni.trim();
    const ficha: AppUser = {
      uid,
      nombre: datos.nombre.trim(),
      apellido: datos.apellido.trim(),
      dni,
      telefono: datos.telefono.trim(),
      fechaNacimiento: datos.fechaNacimiento,
      email: datos.email.trim().toLowerCase(),
      role: opciones.role ?? 'socio',
      tier: TIER_INICIAL,
      puntosDisponibles: 0,
      puntosVigentes: 0,
      puntosHistoricos: 0,
      emailVerificado: false,
      ultimaCompra: null,
      creadoEn: new Date().toISOString(),
      altaEnCaja: opciones.altaEnCaja ?? false,
      activo: true,
    };

    await runTransaction(this.firestore, async (tx) => {
      const dniRef = doc(this.firestore, 'dniIndex', dni);
      if ((await tx.get(dniRef)).exists()) {
        throw new Error('Ese DNI ya está registrado en el club.');
      }
      tx.set(dniRef, { uid });
      tx.set(this.ref(uid), ficha);
    });

    return ficha;
  }

  async obtener(uid: string): Promise<AppUser | null> {
    const snap = await getDoc(this.ref(uid));
    return snap.exists() ? (snap.data() as AppUser) : null;
  }

  async actualizar(uid: string, patch: Partial<AppUser>): Promise<void> {
    await updateDoc(this.ref(uid), patch);
  }

  /**
   * Busca la ficha por DNI o email, que es lo que el socio presenta en caja.
   * Se resuelven las dos consultas en paralelo porque Firestore no tiene OR entre campos
   * distintos sin un índice dedicado.
   */
  async buscar(termino: string): Promise<AppUser[]> {
    const t = termino.trim().toLowerCase();
    if (!t) return [];

    const [porDni, porEmail] = await Promise.all([
      getDocs(query(this.col(), where('dni', '==', t), limit(5))),
      getDocs(query(this.col(), where('email', '==', t), limit(5))),
    ]);

    const porUid = new Map<string, AppUser>();
    for (const snap of [...porDni.docs, ...porEmail.docs]) {
      porUid.set(snap.id, snap.data() as AppUser);
    }
    return [...porUid.values()];
  }

  /**
   * Chequeo previo para avisarle al operador antes de crear la cuenta. La garantía real
   * la da `crearFicha`, que reserva el DNI de forma atómica.
   */
  async existeDni(dni: string): Promise<boolean> {
    const snap = await getDoc(doc(this.firestore, 'dniIndex', dni.trim()));
    return snap.exists();
  }

  /**
   * Chequeo de disponibilidad para el formulario de registro, antes de que exista sesión.
   * `dniIndex` y `users` no se pueden leer sin estar logueado, así que esto pasa por la
   * Cloud Function `chequearDisponibilidad`.
   *
   * runInInjectionContext a propósito: esto lo llaman los async validators del formulario
   * de registro, que Angular Forms dispara desde su propia maquinaria interna, fuera de
   * cualquier contexto de inyección — sin esto, httpsCallable (que sí lo necesita) nunca
   * llega a resolver, y el campo se queda trabado en "Comprobando…" para siempre, sin
   * fallar ni avisar nada.
   */
  async chequearDisponibilidad(datos: { dni?: string; email?: string }): Promise<Disponibilidad> {
    return runInInjectionContext(this.injector, async () => {
      const fn = httpsCallable<{ dni?: string; email?: string }, Disponibilidad>(
        this.functions,
        'chequearDisponibilidad',
      );
      const resultado = await fn(datos);
      return resultado.data;
    });
  }

  /**
   * Borra un socio para siempre: cuenta de Auth, ficha y reserva de DNI. Corre en la
   * Cloud Function `eliminarSocio` porque borrar la cuenta de Auth de otra persona
   * necesita el SDK de admin.
   */
  async eliminar(uid: string): Promise<void> {
    const fn = httpsCallable<{ uid: string }, { ok: true }>(this.functions, 'eliminarSocio');
    await fn({ uid });
  }

  async listar(opciones: { tier?: TierId; max?: number } = {}): Promise<AppUser[]> {
    const restricciones = [];
    if (opciones.tier) restricciones.push(where('tier', '==', opciones.tier));
    restricciones.push(orderBy('creadoEn', 'desc'));
    restricciones.push(limit(opciones.max ?? 200));

    const snap = await getDocs(query(this.col(), ...restricciones));
    return snap.docs.map((d) => d.data() as AppUser);
  }

  /**
   * Socios que cumplen años en la fecha dada.
   *
   * `fechaNacimiento` se guarda como `YYYY-MM-DD`, así que el mes y día se comparan en
   * memoria: Firestore no puede filtrar por una porción del string.
   */
  async cumpleanosDe(fecha: Date): Promise<AppUser[]> {
    const mesDia = `${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    const socios = await this.listar({ max: 1000 });
    return socios.filter((s) => s.activo && s.fechaNacimiento?.slice(5) === mesDia);
  }
}
