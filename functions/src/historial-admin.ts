import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { db } from './admin.js';
import { AppUser, MovimientoAdmin, Transaction } from './types.js';

function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}

async function nombreDe(uid: string): Promise<string> {
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return '(cuenta borrada)';
  return nombreCompleto(snap.data() as AppUser);
}

/**
 * Registra un movimiento en el historial de auditoría de admins (`historialAdmin`). Vive
 * aparte de `transactions`/`users` a propósito — tiene que sobrevivir aunque el socio
 * afectado se borre después: `eliminarSocio` borra TODO el historial propio del socio
 * (`transactions`, `coupons`, `soporteTickets`); si el registro de auditoría viviera ahí, un
 * admin podría borrar la prueba de lo que hizo con solo borrar al socio.
 *
 * Sin `id`, genera uno nuevo (altas/bajas, que no tienen un documento propio del que
 * reusar el id). Con `id` (la Cloud Function del trigger de más abajo pasa el id de la
 * transacción), el `set` es idempotente: si Firestore reintenta el evento, no duplica el
 * movimiento.
 */
export async function registrarMovimientoAdmin(
  datos: Omit<MovimientoAdmin, 'id' | 'adminNombre'>,
  id?: string,
): Promise<void> {
  const adminNombre = await nombreDe(datos.adminUid);
  const ref = id ? db.collection('historialAdmin').doc(id) : db.collection('historialAdmin').doc();
  await ref.set({ ...datos, adminNombre } satisfies Omit<MovimientoAdmin, 'id'>);
}

/**
 * Cada compra cargada queda en `transactions` con el uid de quien la cargó
 * (`operadorUid`) — este trigger arma el historial de auditoría a partir de eso, sin tocar
 * ningún flujo existente: Operaciones ("Cargar compra") no sabe que esto existe, sigue
 * escribiendo en `transactions` exactamente igual que antes.
 *
 * El chequeo de `tipo === 'ajuste'` queda por si algún día vuelve a existir un ajuste manual
 * con operador (el botón "Ajustar puntos" en Socios se sacó — confundía puntos con
 * créditos — así que hoy nadie genera ese tipo). Los canjes (`tipo: 'canje'`) y los créditos
 * de cumpleaños (`tipo: 'cumpleanos'`) tampoco tienen operador — los genera el sistema — así
 * que quedan afuera solos.
 */
export const registrarMovimientoDeTransaccion = onDocumentCreated('transactions/{id}', async (event) => {
  const snap = event.data;
  if (!snap) return;

  const transaccion = snap.data() as Transaction;
  if (!transaccion.operadorUid) return;
  if (transaccion.tipo !== 'compra' && transaccion.tipo !== 'ajuste') return;

  const socioNombre = await nombreDe(transaccion.uid);

  await registrarMovimientoAdmin(
    {
      adminUid: transaccion.operadorUid,
      tipo: transaccion.tipo === 'compra' ? 'compra' : 'ajustePuntos',
      socioUid: transaccion.uid,
      socioNombre,
      detalle: transaccion.descripcion,
      monto: transaccion.monto,
      puntos: transaccion.puntos,
      fecha: transaccion.fecha,
    },
    snap.id,
  );
});
