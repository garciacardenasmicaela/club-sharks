import { Injectable, inject } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';

export interface MensajeSoporte {
  asunto: string;
  cuerpo: string;
  /** Solo hace falta si no hay sesión iniciada. */
  nombre?: string;
  email?: string;
}

/** Mensajes de soporte técnico: la Cloud Function `enviarSoporte` los reenvía al dueño del club. */
@Injectable({ providedIn: 'root' })
export class SoporteService {
  private readonly functions = inject(Functions);

  async enviar(datos: MensajeSoporte): Promise<void> {
    const fn = httpsCallable<MensajeSoporte, { ok: true }>(this.functions, 'enviarSoporte');
    await fn(datos);
  }
}
