/** Argentina está en UTC-3 todo el año (no tiene horario de verano). */
const OFFSET_ARGENTINA_MS = 3 * 60 * 60 * 1000;

/**
 * Traduce un instante a la fecha/hora de Argentina, para que las comparaciones de
 * calendario (agrupar por mes, "a qué año pertenece") coincidan con el reloj del club y no
 * con el huso horario del navegador de quien esté mirando la pantalla en ese momento.
 *
 * Sin esto, `new Date(fecha).getMonth()` usa el huso local del navegador: en la mayoría de
 * los casos coincide (el club opera en Argentina), pero un admin viendo el panel desde otro
 * huso, o con el reloj del sistema mal configurado, puede ver una compra de último momento
 * del mes agrupada en el mes siguiente (o anterior). Espejo de `aFechaArgentina` del lado
 * del servidor (functions/src/fecha-argentina.ts): mismo cálculo, para que Métricas
 * (cliente) e Historial (Cloud Function) agrupen exactamente igual.
 */
export function aFechaArgentina(fecha: Date): Date {
  return new Date(fecha.getTime() - OFFSET_ARGENTINA_MS);
}
