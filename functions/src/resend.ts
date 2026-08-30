import { defineSecret } from 'firebase-functions/params';
import { Resend } from 'resend';

export const RESEND_API_KEY = defineSecret('RESEND_API_KEY');

/** Remitente de todos los correos del club. Configurable sin tocar código. */
export const REMITENTE = process.env['CLUB_SHARKS_REMITENTE'] || 'Club Sharks <club@clubsharks.com.ar>';

let cliente: Resend | null = null;

export function resendClient(): Resend {
  if (!cliente) cliente = new Resend(RESEND_API_KEY.value());
  return cliente;
}

export async function enviarCorreo(datos: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<void> {
  const { error } = await resendClient().emails.send({
    from: REMITENTE,
    to: datos.to,
    subject: datos.subject,
    html: datos.html,
    ...(datos.replyTo ? { replyTo: datos.replyTo } : {}),
  });
  if (error) throw new Error(`Resend: ${error.message}`);
}
