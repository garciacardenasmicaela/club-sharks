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
 *
 * `timeoutSeconds`/`memory` explícitos (el default de una función llamada es 60s): con una
 * audiencia grande, mandar todos los lotes de a 100 por Resend puede superar ese default y
 * la función se corta a mitad de camino — algunos socios ya recibieron el correo pero la
 * campaña queda sin marcar como enviada, y un reintento manda todo de nuevo desde el
 * principio (ver el chequeo de `campanaId` ya enviada, un poco más abajo, que cubre el
 * caso de reintentar sobre una campaña que sí había terminado de mandarse, pero NO el caso
 * de un corte a mitad de camino: ese reintento sí volvería a mandarle a quien ya había
 * recibido el correo en el intento cortado). 1800s (30 min, el tope real está en 3600s)
 * cubre una audiencia bastante más grande que la de cualquier campaña real hoy — si el club
 * llegara a crecer lo suficiente como para necesitar más margen todavía, el paso siguiente
 * es guardar qué lotes ya se mandaron (no solo si la campaña terminó entera) para que un
 * reintento arranque donde quedó, en vez de estirar el timeout de nuevo.
 */
export const enviarCampana = onCall<EnviarCampanaData>(
  { secrets: [RESEND_API_KEY], memory: '512MiB', timeoutSeconds: 1800 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
    if (!(await esAdmin(uid))) throw new HttpsError('permission-denied', 'Solo un administrador puede enviar campañas.');

    const { asunto, cuerpo, tiersDestino, campanaId } = request.data ?? ({} as EnviarCampanaData);
    if (!asunto?.trim() || !cuerpo?.trim()) {
      throw new HttpsError('invalid-argument', 'Faltan el asunto o el cuerpo del correo.');
    }

    // Si ya se había mandado esta misma campaña (el navegador reintentó sobre el mismo
    // campanaId, por ejemplo después de un error de red al recibir la respuesta aunque el
    // envío sí hubiera terminado bien del lado del servidor), no se manda dos veces.
    let existente: FirebaseFirestore.DocumentSnapshot | null = null;
    if (campanaId) {
      existente = await db.collection('campaigns').doc(campanaId).get();
      if (existente.exists && (existente.data() as Campaign).estado === 'enviada') {
        const campana = existente.data() as Campaign;
        return { campanaId, destinatarios: campana.destinatarios };
      }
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
      // Bug real, encontrado en producción: `.update()` en vez de `.set(..., { merge:
      // true })` — un envío directo (sin pasar antes por "Guardar borrador") llega acá con
      // un campanaId que el cliente generó pero NUNCA escribió en Firestore, así que el
      // documento no existe todavía. `.update()` sobre un documento inexistente tira
      // "NOT_FOUND": los correos ya se habían mandado (Resend no se deshace), pero la
      // campaña nunca quedaba guardada en el historial y la admin veía un error como si
      // el envío hubiera fallado entero. `.set(..., { merge: true })` funciona tanto si el
      // documento ya existía (un borrador guardado antes, o un reintento) como si no.
      const creadaEn = existente?.exists ? (existente.data() as Campaign).creadaEn : enviadaEn;
      await db.collection('campaigns').doc(campanaId).set({ ...patch, creadaEn }, { merge: true });
    } else {
      const ref = await db.collection('campaigns').add({
        ...patch,
        creadaEn: enviadaEn,
      } satisfies Omit<Campaign, 'id'>);
      idFinal = ref.id;
    }

    return { campanaId: idFinal, destinatarios: destinatarios.length };
  },
);
