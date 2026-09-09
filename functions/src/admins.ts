import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';
import { AppUser } from './types.js';

async function esSuperAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).superAdmin === true;
}

/**
 * Asigna o saca el rol de admin a un socio. Solo lo puede pedir el "admin de admins"
 * (`superAdmin`) — ni siquiera otro admin común, para que ningún admin de local pueda
 * promoverse a sí mismo, promover a un cómplice, ni sacarle el rol a otro admin para
 * taparle algo.
 *
 * Corre acá (no un `update()` directo del cliente) porque firestore.rules ya no deja tocar
 * `role`/`superAdmin` en un update normal — ver el comentario largo ahí. Esta función es la
 * única puerta para cambiar el rol de alguien.
 */
export const alternarRolAdmin = onCall<{ uid: string; esAdmin: boolean }>(async (request) => {
  const llamadorUid = request.auth?.uid;
  if (!llamadorUid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esSuperAdmin(llamadorUid))) {
    throw new HttpsError('permission-denied', 'Solo el admin de admins puede hacer esto.');
  }

  const { uid, esAdmin: nuevoEsAdmin } = request.data ?? ({} as { uid?: string; esAdmin?: boolean });
  if (!uid || typeof uid !== 'string' || typeof nuevoEsAdmin !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Faltan datos del socio.');
  }
  if (uid === llamadorUid) {
    throw new HttpsError('failed-precondition', 'No podés cambiar tu propio rol desde acá.');
  }

  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'No se encontró la ficha del socio.');
  const socio = snap.data() as AppUser;
  if (socio.superAdmin) {
    throw new HttpsError('failed-precondition', 'No se puede tocar el rol de otro admin de admins desde acá.');
  }

  await userRef.update({ role: nuevoEsAdmin ? 'admin' : 'socio' });
  return { ok: true as const };
});
