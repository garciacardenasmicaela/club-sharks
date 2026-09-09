import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db } from './admin.js';
import { registrarMovimientoAdmin } from './historial-admin.js';
import { AppUser } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}

/**
 * El registro de auditoría es best-effort a propósito: para cuando esto corre, borrar o
 * activar/desactivar al socio ya se hizo y ya está confirmado — un problema puntual acá
 * (poco probable: el SDK de admin no pasa por Storage/Firestore Rules) no tiene que
 * devolverle un error al admin por una acción que en los hechos ya se completó. Queda en
 * los logs de Cloud Functions si hiciera falta investigar.
 */
async function registrarMovimientoBestEffort(
  ...args: Parameters<typeof registrarMovimientoAdmin>
): Promise<void> {
  try {
    await registrarMovimientoAdmin(...args);
  } catch (error) {
    console.error('No se pudo registrar el movimiento en el historial de auditoría', error);
  }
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

  await registrarMovimientoBestEffort({
    adminUid: llamadorUid,
    tipo: 'eliminarSocio',
    socioUid: uid,
    socioNombre: nombreCompleto(socio),
    detalle: `Borró la cuenta de ${nombreCompleto(socio)}.`,
    monto: null,
    puntos: null,
    fecha: new Date().toISOString(),
  });

  return { ok: true, transacciones, cupones, tickets };
});

/**
 * Activa/desactiva a un socio. Antes esto era un simple `update({ activo: false })` desde
 * el cliente: la ficha quedaba marcada, pero la cuenta de Firebase Auth seguía intacta —
 * un socio "desactivado" podía iniciar sesión y usar el club exactamente igual que
 * cualquier otro, así que en la práctica "Desactivar" no desactivaba nada de verdad.
 *
 * Ahora, además de la ficha, esto deshabilita la cuenta en Firebase Auth
 * (`disabled: true`): `signInWithEmailAndPassword` la rechaza directo con
 * `auth/user-disabled` (traducido en el cliente al cartel de "cuenta desactivada"), antes
 * de que el socio llegue a ver nada del club. `AuthService.ingresar()` del lado del
 * cliente además vuelve a chequear `activo` en la ficha como red de seguridad — cubre, sin
 * hacer falta ningún backfill, a los socios que ya habían quedado desactivados con el
 * método viejo (ficha en false, pero Auth todavía sin el `disabled` puesto).
 */
export const alternarActivoSocio = onCall<{ uid: string; activo: boolean }>(async (request) => {
  const llamadorUid = request.auth?.uid;
  if (!llamadorUid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(llamadorUid))) {
    throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
  }

  const { uid, activo } = request.data ?? ({} as { uid?: string; activo?: boolean });
  if (!uid || typeof uid !== 'string' || typeof activo !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Faltan datos del socio.');
  }
  if (uid === llamadorUid && !activo) {
    throw new HttpsError('failed-precondition', 'No podés desactivar tu propia cuenta desde acá.');
  }

  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'No se encontró la ficha del socio.');
  const socio = snap.data() as AppUser;

  await auth.updateUser(uid, { disabled: !activo }).catch((error) => {
    // Si la cuenta de Auth ya no existe (alta que nunca se completó, por ejemplo), la
    // ficha igual se puede marcar — no hay nada más que deshabilitar del otro lado.
    if (error?.code !== 'auth/user-not-found') throw error;
  });
  await userRef.update({ activo });

  await registrarMovimientoBestEffort({
    adminUid: llamadorUid,
    tipo: activo ? 'activarSocio' : 'desactivarSocio',
    socioUid: uid,
    socioNombre: nombreCompleto(socio),
    detalle: activo
      ? `Reactivó la cuenta de ${nombreCompleto(socio)}.`
      : `Desactivó la cuenta de ${nombreCompleto(socio)}.`,
    monto: null,
    puntos: null,
    fecha: new Date().toISOString(),
  });

  return { ok: true };
});
