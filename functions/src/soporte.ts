import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';
import { enviarCorreo, RESEND_API_KEY } from './resend.js';
import { AppUser } from './types.js';

const ASUNTO_MAXIMO = 150;
const CUERPO_MAXIMO = 4000;
const COOLDOWN_SEGUNDOS = 60;

/** A dónde llegan los mensajes de soporte. Configurable sin tocar código. */
const DESTINO = process.env['CLUB_SHARKS_SOPORTE_EMAIL'] || 'garciacardenasmicaela@gmail.com';

interface SoporteData {
  asunto: string;
  cuerpo: string;
  /** Solo hace falta si no hay sesión iniciada: es quien no puede entrar a su cuenta. */
  nombre?: string;
  email?: string;
}

function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Manda un correo de soporte al dueño del club, sin que quien escribe vea nunca esa
 * dirección: el cliente solo le habla a esta función, `DESTINO` vive únicamente acá.
 *
 * Sin `onCall({ ... })` autenticado a propósito: hace falta que también lo pueda usar
 * alguien que no puede entrar a su cuenta (no le llegó el código, se le olvidó la
 * contraseña) desde la pantalla de login, donde todavía no hay sesión.
 */
export const enviarSoporte = onCall<SoporteData>({ secrets: [RESEND_API_KEY] }, async (request) => {
  const asunto = request.data?.asunto?.trim();
  const cuerpo = request.data?.cuerpo?.trim();
  if (!asunto || !cuerpo) {
    throw new HttpsError('invalid-argument', 'Completá el asunto y el mensaje.');
  }
  if (asunto.length > ASUNTO_MAXIMO || cuerpo.length > CUERPO_MAXIMO) {
    throw new HttpsError('invalid-argument', 'El mensaje es demasiado largo.');
  }

  let nombreContacto = request.data?.nombre?.trim() || '';
  let emailContacto = request.data?.email?.trim().toLowerCase() || '';

  // Logueado, la identidad sale de la ficha real y no de lo que mande el cliente.
  const uid = request.auth?.uid;
  if (uid) {
    const snap = await db.collection('users').doc(uid).get();
    if (snap.exists) {
      const socio = snap.data() as AppUser;
      nombreContacto = `${socio.nombre} ${socio.apellido}`.trim();
      emailContacto = socio.email;
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailContacto)) {
    throw new HttpsError('invalid-argument', 'Hace falta un correo de contacto válido.');
  }

  // Sin sesión no hay uid para atar el cooldown; se usa el correo que mandó, normalizado
  // para que sirva de id de documento.
  const clave = emailContacto.replace(/[^a-z0-9._-]/gi, '_');
  const cooldownRef = db.collection('soporteRateLimit').doc(clave);
  const anterior = await cooldownRef.get();
  if (anterior.exists) {
    const enviadoEn = new Date(anterior.data()!['enviadoEn']);
    if ((Date.now() - enviadoEn.getTime()) / 1000 < COOLDOWN_SEGUNDOS) {
      throw new HttpsError('resource-exhausted', 'Esperá un momento antes de mandar otro mensaje.');
    }
  }
  await cooldownRef.set({ enviadoEn: new Date().toISOString() });

  await enviarCorreo({
    to: DESTINO,
    subject: `[Soporte Club Sharks] ${asunto}`,
    replyTo: emailContacto,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 560px; margin: 0 auto;">
        <p><strong>De:</strong> ${escaparHtml(nombreContacto || 'Sin nombre')} (${escaparHtml(emailContacto)})</p>
        <p><strong>Asunto:</strong> ${escaparHtml(asunto)}</p>
        <hr />
        <p style="white-space: pre-wrap;">${escaparHtml(cuerpo)}</p>
      </div>
    `,
  });

  return { ok: true };
});
