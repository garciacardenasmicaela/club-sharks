import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  writeBatch,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { BirthdayRun, Campaign } from '../models/notification.model';
import { AppUser, TierId } from '../models/user.model';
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

  private campanasCol() {
    return collection(this.firestore, 'campaigns');
  }

  /**
   * Genera un id de campaña sin escribir nada todavía (`doc()` sin segundo argumento solo
   * arma el id del lado del cliente). Para que un reintento de `enviar()` (ej. la red se
   * corta justo al volver la respuesta, aunque el envío ya haya terminado bien del lado
   * del servidor) apunte SIEMPRE al mismo id — así `enviarCampana` puede darse cuenta de
   * que esa campaña ya se mandó y no reenviarla a todo el mundo de nuevo.
   */
  nuevoIdCampana(): string {
    return doc(this.campanasCol()).id;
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
   * Fuerza la corrida de cumpleaños de hoy desde el panel. Corre en la Cloud Function
   * `correrCumpleanosManual`, que comparte toda la lógica (puntos, cupón de 20% y correo)
   * con la corrida automática diaria — así el botón manual tiene exactamente el mismo
   * efecto que esperar a que corra sola, en vez de una versión vieja e incompleta.
   */
  async correrCumpleanos(): Promise<BirthdayRun> {
    const fn = httpsCallable<void, BirthdayRun>(this.functions, 'correrCumpleanosManual');
    const resultado = await fn();
    return resultado.data;
  }
}
