import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';
import { REMITENTE, resendClient, RESEND_API_KEY } from './resend.js';
import { TierId } from './config.js';
import { AppUser, Campaign } from './types.js';

const LOTE_RESEND = 100;

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

async function audiencia(tiersDestino: TierId[]): Promise<AppUser[]> {
  const snap = await db.collection('users').where('activo', '==', true).get();
  return snap.docs
    .map((d) => d.data() as AppUser)
    .filter((s) => s.emailVerificado && (tiersDestino.length === 0 || tiersDestino.includes(s.tier)));
}

function envoltorio(cuerpo: string): string {
  return `<div style="font-family: system-ui, sans-serif; max-width: 560px; margin: 0 auto; white-space: pre-wrap;">${cuerpo}</div>`;
}

interface EnviarCampanaData {
  asunto: string;
  cuerpo: string;
  tiersDestino: TierId[];
  campanaId?: string;
}

/**
 * Envía una campaña de verdad: resuelve la audiencia, manda los correos por Resend en
 * lotes de a 100 y deja la campaña marcada como enviada.
 *
 * Reemplaza a `NotificationService.enviar`, que solo dejaba el registro en Firestore sin
 * mandar nada. El cliente sigue guardando borradores directo en Firestore (las reglas ya
 * lo permiten solo para admins); acá solo se llega al confirmar el envío.
 */
export const enviarCampana = onCall<EnviarCampanaData>({ secrets: [RESEND_API_KEY] }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(uid))) throw new HttpsError('permission-denied', 'Solo un administrador puede enviar campañas.');

  const { asunto, cuerpo, tiersDestino, campanaId } = request.data ?? ({} as EnviarCampanaData);
  if (!asunto?.trim() || !cuerpo?.trim()) {
    throw new HttpsError('invalid-argument', 'Faltan el asunto o el cuerpo del correo.');
  }

  const destinatarios = await audiencia(tiersDestino ?? []);
  const html = envoltorio(cuerpo);

  const resend = resendClient();
  for (let i = 0; i < destinatarios.length; i += LOTE_RESEND) {
    const lote = destinatarios.slice(i, i + LOTE_RESEND);
    if (lote.length === 0) continue;
    const { error } = await resend.batch.send(
      lote.map((socio) => ({ from: REMITENTE, to: socio.email, subject: asunto, html })),
    );
    if (error) throw new HttpsError('internal', `No se pudo enviar la campaña: ${error.message}`);
  }

  const enviadaEn = new Date().toISOString();
  const patch = {
    asunto,
    cuerpo,
    tiersDestino: tiersDestino ?? [],
    estado: 'enviada' as const,
    destinatarios: destinatarios.length,
    enviadaEn,
  };

  let idFinal = campanaId;
  if (campanaId) {
    await db.collection('campaigns').doc(campanaId).update(patch);
  } else {
    const ref = await db.collection('campaigns').add({
      ...patch,
      creadaEn: enviadaEn,
    } satisfies Omit<Campaign, 'id'>);
    idFinal = ref.id;
  }

  return { campanaId: idFinal, destinatarios: destinatarios.length };
});
