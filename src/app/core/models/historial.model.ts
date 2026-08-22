/**
 * Cierre anual: resumen de un año ya terminado, archivado por la Cloud Function
 * `cerrarAnio` (o cargado de ejemplo con `sembrarHistorialEjemplo`). Vive en
 * `historialAnual/{anio}`. Es lo que evita tener que reescanear años de `transactions`
 * cada vez que se quiere mirar para atrás.
 */
export interface HistorialAnual {
  anio: number;
  facturacionTotal: number;
  /** Los 12 meses del año, del 1 (enero) al 12 (diciembre). */
  facturacionPorMes: { mes: number; total: number }[];
  comprasTotales: number;
  ticketPromedio: number;
  puntosOtorgados: number;
  altasDelAnio: number;
  cuponesEmitidos: number;
  cuponesUsados: number;
  /** ISO */
  generadoEn: string;
  /** Datos de muestra para probar la pantalla, no un cierre real. */
  esEjemplo: boolean;
}
