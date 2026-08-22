import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db } from './admin.js';
import { AppUser } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/**
 * Borra un socio para siempre: la cuenta de Firebase Auth, la ficha y la reserva de DNI.
 *
 * Los movimientos (`transactions`) y los cupones que haya emitido quedan intactos —son el
 * libro contable del club y no se tocan— pero ya no van a poder asociarse a una ficha
 * viva. Solo lo puede pedir un admin, y nunca sobre sí mismo (para que no se quede el
 * club sin ningún admin por accidente).
 */
export const eliminarSocio = onCall<{ uid: string }>(async (request) => {
  const llamadorUid = request.auth?.uid;
  if (!llamadorUid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(llamadorUid))) {
    throw new HttpsError('permission-denied', 'Solo un administrador puede borrar socios.');
  }

  const uid = request.data?.uid;
  if (!uid || typeof uid !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta el socio a borrar.');
  }
  if (uid === llamadorUid) {
    throw new HttpsError('failed-precondition', 'No podés borrar tu propia cuenta desde acá.');
  }

  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'No se encontró la ficha del socio.');
  const socio = snap.data() as AppUser;

  await auth.deleteUser(uid).catch((error) => {
    // Si ya no existe en Auth (por ejemplo, un alta que nunca se completó), seguimos con
    // el borrado de Firestore igual.
    if (error?.code !== 'auth/user-not-found') throw error;
  });

  const batch = db.batch();
  batch.delete(userRef);
  batch.delete(db.collection('dniIndex').doc(socio.dni));
  await batch.commit();

  return { ok: true };
});
