import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db } from './admin.js';
import { AppUser, Coupon, HistorialAnual, Transaction } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/** Argentina está en UTC-3 todo el año (no tiene horario de verano). */
const OFFSET_ARGENTINA_MS = 3 * 60 * 60 * 1000;

/**
 * Traduce un instante a la fecha/hora de Argentina, para que el corte de año y el
 * agrupado por mes coincidan con el calendario del club y no con UTC. Sin esto, una compra
 * de las últimas horas del 31/12 (hora Argentina) se contaba en el año o el mes siguiente.
 */
export function aFechaArgentina(fecha: Date): Date {
  return new Date(fecha.getTime() - OFFSET_ARGENTINA_MS);
}

/**
 * Calcula el resumen de un año a partir del histórico real: `transactions`, `coupons` y
 * `users`. Es lo que reemplaza tener que escanear todo el histórico desde la pantalla de
 * Métricas — una vez cerrado el año, esto queda fijo en un solo documento.
 */
async function calcularHistorialReal(anio: number): Promise<HistorialAnual> {
  // Medianoche del 1° de enero en Argentina es las 03:00 UTC.
  const inicio = new Date(Date.UTC(anio, 0, 1, 3, 0, 0)).toISOString();
  const fin = new Date(Date.UTC(anio + 1, 0, 1, 3, 0, 0)).toISOString();

  const [transaccionesSnap, cuponesSnap, altasSnap] = await Promise.all([
    db.collection('transactions').where('fecha', '>=', inicio).where('fecha', '<', fin).get(),
    db.collection('coupons').where('creadoEn', '>=', inicio).where('creadoEn', '<', fin).get(),
    db.collection('users').where('creadoEn', '>=', inicio).where('creadoEn', '<', fin).get(),
  ]);

  const transacciones = transaccionesSnap.docs.map((d) => d.data() as Transaction);
  const compras = transacciones.filter((t) => t.tipo === 'compra');
  const puntosOtorgados = transacciones
    .filter((t) => t.puntos > 0)
    .reduce((total, t) => total + t.puntos, 0);

  const facturacionPorMes = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, total: 0 }));
  let facturacionTotal = 0;
  for (const compra of compras) {
    const monto = compra.monto ?? 0;
    const mes = aFechaArgentina(new Date(compra.fecha)).getUTCMonth();
    facturacionPorMes[mes].total += monto;
    facturacionTotal += monto;
  }

  const cupones = cuponesSnap.docs.map((d) => d.data() as Coupon);

  return {
    anio,
    facturacionTotal,
    facturacionPorMes,
    comprasTotales: compras.length,
    ticketPromedio: compras.length ? Math.round(facturacionTotal / compras.length) : 0,
    puntosOtorgados,
    altasDelAnio: altasSnap.size,
    cuponesEmitidos: cupones.length,
    cuponesUsados: cupones.filter((c) => c.estado === 'usado').length,
    generadoEn: new Date().toISOString(),
    esEjemplo: false,
  };
}

/**
 * Cierre automático: corre el 1 de enero y archiva el año que acaba de terminar. De ahí en
 * adelante, ver ese año en el panel es leer un documento en vez de recalcular sobre todo
 * el histórico — así la pantalla de Historial no se vuelve más lenta con los años.
 */
export const cerrarAnio = onSchedule(
  {
    schedule: '10 0 1 1 *',
    timeZone: 'America/Argentina/Buenos_Aires',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async () => {
    const anioCerrado = new Date().getFullYear() - 1;
    const ref = db.collection('historialAnual').doc(String(anioCerrado));

    if ((await ref.get()).exists) {
      logger.info(`cerrarAnio: ${anioCerrado} ya estaba archivado.`);
      return;
    }

    const historial = await calcularHistorialReal(anioCerrado);
    await ref.set(historial);
    logger.info(`cerrarAnio: archivado ${anioCerrado} (${historial.comprasTotales} compras).`);
  },
);

/**
 * Recalcula a mano el cierre de un año (por si hace falta rehacerlo). Solo admin.
 */
export const recalcularHistorial = onCall<{ anio: number }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(uid))) throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');

  const anio = request.data?.anio;
  if (!Number.isInteger(anio)) throw new HttpsError('invalid-argument', 'Falta el año a recalcular.');

  const historial = await calcularHistorialReal(anio);
  await db.collection('historialAnual').doc(String(anio)).set(historial);
  return historial;
});

/**
 * Carga un 2025 de ejemplo para poder ver la pantalla de Historial con datos, mientras el
 * club todavía no tiene un año real cerrado. Números de muestra, no salen de compras
 * reales — quedan marcados con `esEjemplo: true` para no confundirlos con un cierre real.
 */
export const sembrarHistorialEjemplo = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(uid))) throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');

  const anio = 2025;
  const facturacionPorMes = [
    980_000, 890_000, 1_150_000, 1_320_000, 1_480_000, 1_610_000, 1_750_000, 1_690_000,
    1_540_000, 1_710_000, 1_980_000, 2_350_000,
  ].map((total, i) => ({ mes: i + 1, total }));
  const facturacionTotal = facturacionPorMes.reduce((total, m) => total + m.total, 0);
  const comprasTotales = 618;

  const historial: HistorialAnual = {
    anio,
    facturacionTotal,
    facturacionPorMes,
    comprasTotales,
    ticketPromedio: Math.round(facturacionTotal / comprasTotales),
    puntosOtorgados: Math.round(facturacionTotal / 10),
    altasDelAnio: 342,
    cuponesEmitidos: 214,
    cuponesUsados: 168,
    generadoEn: new Date().toISOString(),
    esEjemplo: true,
  };

  await db.collection('historialAnual').doc(String(anio)).set(historial);
  return historial;
});
