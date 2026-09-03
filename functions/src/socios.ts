import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db } from './admin.js';
import { AppUser } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/**
 * Borra todos los documentos de `coleccion` donde `campo == uid`, en lotes de 450 (el
 * límite de un batch de Firestore es 500 operaciones; se deja margen). Devuelve cuántos
 * se borraron, solo para el log.
 */
async function borrarPorUid(coleccion: string, campo: string, uid: string): Promise<number> {
  const snap = await db.collection(coleccion).where(campo, '==', uid).get();
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 450) {
    const lote = db.batch();
    for (const doc of docs.slice(i, i + 450)) lote.delete(doc.ref);
    await lote.commit();
  }
  return docs.length;
}

/**
 * Borra un socio para siempre: la cuenta de Firebase Auth, la ficha, la reserva de DNI y
 * todo rastro de que existió — sus movimientos (`transactions`), los cupones que haya
 * emitido (`coupons`) y sus tickets de soporte (`soporteTickets`). Es un borrado total e
 * irreversible, a pedido explícito: no queda ningún registro de compras, canjes ni ajustes
 * asociado a este socio (afecta los totales de Métricas, que se recalculan en vivo sobre
 * `transactions`/`coupons`; los años ya cerrados en `historialAnual` no se tocan, quedan
 * fijos como estaban al cierre). Solo lo puede pedir un admin, y nunca sobre sí mismo (para
 * que no se quede el club sin ningún admin por accidente).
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

  const [transacciones, cupones, tickets] = await Promise.all([
    borrarPorUid('transactions', 'uid', uid),
    borrarPorUid('coupons', 'uid', uid),
    borrarPorUid('soporteTickets', 'uid', uid),
  ]);

  const batch = db.batch();
  batch.delete(userRef);
  batch.delete(db.collection('dniIndex').doc(socio.dni));
  await batch.commit();

  return { ok: true, transacciones, cupones, tickets };
});
