import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { BirthdayRun, Campaign } from '../models/notification.model';
import { AppUser, TierId } from '../models/user.model';
import { PointsService } from './points.service';
import { SettingsService } from './settings.service';
import { UserService } from './user.service';

/**
 * Envíos masivos y felicitación de cumpleaños.
 *
 * El envío real de correo corre en la Cloud Function `enviarCampana` (Resend). La corrida
 * de cumpleaños ahora también corre sola todos los días vía `cumpleanosDiario`; el botón
 * manual de acá queda como respaldo para forzarla en el momento.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);
  private readonly users = inject(UserService);
  private readonly points = inject(PointsService);
  private readonly settings = inject(SettingsService);

  private campanasCol() {
    return collection(this.firestore, 'campaigns');
  }

  /** Socios que recibirían una campaña dirigida a esos niveles. Vacío es todos. */
  async audiencia(tiersDestino: TierId[]): Promise<AppUser[]> {
    const socios = await this.users.listar({ max: 1000 });
    return socios.filter(
      (s) =>
        s.activo &&
        s.emailVerificado &&
        (tiersDestino.length === 0 || tiersDestino.includes(s.tier)),
    );
  }

  async listarCampanas(max = 200): Promise<Campaign[]> {
    const snap = await getDocs(query(this.campanasCol(), orderBy('creadaEn', 'desc'), limit(max)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Campaign, 'id'>) }));
  }

  /** Borra campañas para siempre. No queda otro registro: esta lista es el historial. */
  async eliminarCampanas(ids: string[]): Promise<void> {
    const batch = writeBatch(this.firestore);
    for (const id of ids) batch.delete(doc(this.firestore, 'campaigns', id));
    await batch.commit();
  }

  async guardarBorrador(
    datos: Pick<Campaign, 'asunto' | 'cuerpo' | 'tiersDestino'>,
  ): Promise<string> {
    const campana: Omit<Campaign, 'id'> = {
      ...datos,
      estado: 'borrador',
      destinatarios: 0,
      creadaEn: new Date().toISOString(),
      enviadaEn: null,
    };
    const ref = await addDoc(this.campanasCol(), campana);
    return ref.id;
  }

  /**
   * Manda la campaña de verdad: la Cloud Function `enviarCampana` resuelve la audiencia
   * del lado del servidor, dispara los correos por Resend y deja la campaña marcada como
   * enviada.
   */
  async enviar(
    datos: Pick<Campaign, 'asunto' | 'cuerpo' | 'tiersDestino'>,
    campanaId?: string,
  ): Promise<{ campanaId: string; destinatarios: number }> {
    const enviarCampana = httpsCallable<
      Pick<Campaign, 'asunto' | 'cuerpo' | 'tiersDestino'> & { campanaId?: string },
      { campanaId: string; destinatarios: number }
    >(this.functions, 'enviarCampana');

    const resultado = await enviarCampana({ ...datos, campanaId });
    return resultado.data;
  }

  /**
   * Corrida diaria de cumpleaños: acredita los puntos de regalo a quienes cumplen hoy.
   *
   * Es idempotente por fecha, así entrar dos veces al panel el mismo día no regala puntos
   * dos veces. Hoy se dispara a mano desde el panel; con backend pasaría a ser un cron.
   */
  async correrCumpleanos(operadorUid: string, fecha: Date = new Date()): Promise<BirthdayRun> {
    const clave = this.claveFecha(fecha);
    const ref = doc(this.firestore, 'birthdayRuns', clave);

    const yaCorrida = await getDoc(ref);
    if (yaCorrida.exists()) return yaCorrida.data() as BirthdayRun;

    await this.settings.cargar();
    const puntosPorSocio = this.settings.settings().puntosCumpleanos;
    const cumpleaneros = await this.users.cumpleanosDe(fecha);

    for (const socio of cumpleaneros) {
      await this.points.ajustar(
        socio.uid,
        puntosPorSocio,
        '¡Feliz cumpleaños! Puntos de regalo del Club Sharks',
        operadorUid,
        'cumpleanos',
      );
    }

    const corrida: BirthdayRun = {
      fecha: clave,
      socios: cumpleaneros.map((s) => s.uid),
      puntosPorSocio,
      ejecutadaEn: new Date().toISOString(),
    };
    await setDoc(ref, corrida);
    return corrida;
  }

  private claveFecha(fecha: Date): string {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }
}
