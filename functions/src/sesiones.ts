import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';

/** Máximo de dispositivos con sesión simultánea por socio. Al pedirse el 1º ingreso de un
 *  3º dispositivo, se rechaza — la clienta pidió bloquear, no desloguear al más viejo. */
const MAX_DISPOSITIVOS = 2;

/** Un dispositivo sin actividad hace más de esto libera su lugar solo, sin que nadie tenga
 *  que cerrar sesión a mano — evita que un teléfono perdido o un navegador que nunca se
 *  volvió a abrir deje una cuenta trabada en 2 dispositivos para siempre. */
const DIAS_INACTIVIDAD_LIBERA = 30;

/** Colección plana (no subcolección de `users`), como `transactions`/`coupons`: mismo
 *  criterio del resto del proyecto para todo lo que un admin también necesita poder leer
 *  entre socios. El id del documento es `${uid}_${deviceId}` — determinístico, así
 *  "registrar de nuevo el mismo dispositivo" es releer/actualizar ese mismo doc, nunca
 *  crear uno repetido. */
function idSesion(uid: string, deviceId: string): string {
  return `${uid}_${deviceId}`;
}

/**
 * Registra este dispositivo como una de las sesiones activas del socio, o rechaza si ya
 * hay `MAX_DISPOSITIVOS` activos y este es uno nuevo.
 *
 * Separada del onCall de más abajo (que solo valida `request.auth`/`request.data` y
 * delega acá) para poder testearla directo con el fake de Firestore, sin pasar por el
 * wrapper de firebase-functions — mismo patrón que `ajustarPuntos` en puntos.ts.
 */
export async function registrarSesionCore(uid: string, deviceId: string): Promise<void> {
  const ahora = new Date();

  await db.runTransaction(async (tx) => {
    const propia = db.collection('sessions').doc(idSesion(uid, deviceId));
    const propiaSnap = await tx.get(propia);

    if (propiaSnap.exists) {
      tx.update(propia, { ultimaActividad: ahora.toISOString() });
      return;
    }

    const todas = await tx.get(db.collection('sessions').where('uid', '==', uid));
    const limite = ahora.getTime() - DIAS_INACTIVIDAD_LIBERA * 24 * 60 * 60 * 1000;
    const activas = todas.docs.filter((doc) => new Date(doc.data()['ultimaActividad']).getTime() >= limite);

    if (activas.length >= MAX_DISPOSITIVOS) {
      throw new HttpsError(
        'resource-exhausted',
        `Ya tenés sesión iniciada en ${MAX_DISPOSITIVOS} dispositivos. Cerrá sesión en uno de ellos para poder ingresar acá.`,
      );
    }

    tx.set(propia, { uid, deviceId, creadoEn: ahora.toISOString(), ultimaActividad: ahora.toISOString() });
  });
}

/** Libera el lugar de este dispositivo, para que pueda entrar otro. */
export async function cerrarSesionDispositivoCore(uid: string, deviceId: string): Promise<void> {
  await db.collection('sessions').doc(idSesion(uid, deviceId)).delete();
}

/**
 * Se llama tanto al iniciar sesión (ahí sí puede rechazar) como en cada carga de la app con
 * sesión ya guardada (ahí nunca rechaza: el dispositivo ya está registrado, esto solo
 * refresca `ultimaActividad`).
 *
 * Ojo del lado del cliente: para cuando esta función puede rechazar, Firebase Auth ya
 * autenticó al socio (signInWithEmailAndPassword ya resolvió) — si esto tira error, hace
 * falta deshacerlo con signOut() ahí mismo, o quedaría "medio logueado".
 */
export const registrarSesion = onCall<{ deviceId: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');

  const deviceId = request.data?.deviceId;
  if (!deviceId || typeof deviceId !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta identificar el dispositivo.');
  }

  await registrarSesionCore(uid, deviceId);
  return { ok: true };
});

export const cerrarSesionDispositivo = onCall<{ deviceId: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');

  const deviceId = request.data?.deviceId;
  if (deviceId && typeof deviceId === 'string') {
    await cerrarSesionDispositivoCore(uid, deviceId);
  }

  return { ok: true };
});
