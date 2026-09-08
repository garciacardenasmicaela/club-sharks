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

/**
 * Envíos masivos y felicitación de cumpleaños.
 *
 * El envío real de correo corre en la Cloud Function `enviarCampana` (Resend), que resuelve
 * la audiencia del lado del servidor — el cliente no calcula ni previsualiza destinatarios.
 * La corrida de cumpleaños ahora también corre sola todos los días vía `cumpleanosDiario`;
 * el botón manual de acá queda como respaldo para forzarla en el momento.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);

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
    >(
      this.functions,
      'enviarCampana',
      // El default del SDK (70s) es MENOS que el timeout del lado del servidor (1800s,
      // para audiencias grandes): sin este ajuste, con una audiencia lo bastante grande el
      // navegador se rendía y mostraba "error" mientras la Cloud Function seguía mandando
      // correos igual del otro lado — la campaña terminaba enviándose, pero la admin veía
      // un cartel de fallo y quedaba tentada a reintentar (mandando todo de nuevo).
      { timeout: 1_800_000 },
    );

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
