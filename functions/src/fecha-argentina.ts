/** Argentina está en UTC-3 todo el año (no tiene horario de verano). */
const OFFSET_ARGENTINA_MS = 3 * 60 * 60 * 1000;

/**
 * Traduce un instante a la fecha/hora de Argentina, para que las comparaciones de
 * calendario (corte de año, agrupado por mes, "qué día es hoy" para cumpleaños) coincidan
 * con el reloj del club y no con UTC — que es el huso en el que realmente corre esta
 * función en Cloud Functions, sin importar el `timeZone` que tenga el scheduler (ese solo
 * define CUÁNDO dispara, no en qué huso lee `Date` el código de adentro).
 *
 * Sin esto, un `new Date().getDate()` disparado entre las 21:00 y las 23:59 hora Argentina
 * ya cae en el día siguiente en UTC.
 */
export function aFechaArgentina(fecha: Date): Date {
  return new Date(fecha.getTime() - OFFSET_ARGENTINA_MS);
}

/**
 * El instante real (UTC) de las 23:59:59.999 hora Argentina, `diasDespues` días después de
 * la fecha de `desde` (también contada en el calendario de Argentina). Para vencimientos
 * tipo "vale hoy y dos días más": sin pasar por Argentina primero, un `setHours(23,59,59)`
 * corriendo en UTC vence el cupón a las 20:59 hora Argentina, tres horas antes de la
 * medianoche que el socio espera.
 */
export function finDeDiaArgentina(desde: Date, diasDespues: number): Date {
  const enArgentina = aFechaArgentina(desde);
  enArgentina.setUTCDate(enArgentina.getUTCDate() + diasDespues);
  enArgentina.setUTCHours(23, 59, 59, 999);
  return new Date(enArgentina.getTime() + OFFSET_ARGENTINA_MS);
}
