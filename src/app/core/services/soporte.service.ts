import { Injectable, inject } from '@angular/core';
import { Firestore, collection, getDocs, limit, orderBy, query, where } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { SoporteTicket } from '../models/soporte-ticket.model';

export interface MensajeSoporte {
  asunto: string;
  cuerpo: string;
  /** Solo hace falta si no hay sesión iniciada. */
  nombre?: string;
  email?: string;
  /** Campos propios del formulario del portal. */
  tipo?: string;
  sucursal?: string;
  dispositivo?: string;
}

/**
 * Mensajes de soporte técnico: la Cloud Function `enviarSoporte` los reenvía al dueño del
 * club. Cuando hay sesión, además queda un ticket en `soporteTickets` para el seguimiento.
 */
@Injectable({ providedIn: 'root' })
export class SoporteService {
  private readonly functions = inject(Functions);
  private readonly firestore = inject(Firestore);

  async enviar(datos: MensajeSoporte): Promise<{ ticketId: string | null }> {
    const fn = httpsCallable<MensajeSoporte, { ok: true; ticketId: string | null }>(
      this.functions,
      'enviarSoporte',
    );
    const resultado = await fn(datos);
    return { ticketId: resultado.data.ticketId };
  }

  /** Mis solicitudes, para la pantalla de seguimiento del portal. */
  async misSolicitudes(uid: string, max = 20): Promise<SoporteTicket[]> {
    const snap = await getDocs(
      query(
        collection(this.firestore, 'soporteTickets'),
        where('uid', '==', uid),
        orderBy('creadoEn', 'desc'),
        limit(max),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SoporteTicket, 'id'>) }));
  }
}
