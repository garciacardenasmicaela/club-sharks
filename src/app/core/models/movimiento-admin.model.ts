export type TipoMovimientoAdmin =
  | 'compra'
  | 'ajustePuntos'
  | 'activarSocio'
  | 'desactivarSocio'
  | 'eliminarSocio';

/**
 * Un movimiento de auditoría de un admin: qué hizo, a qué socio y cuándo. Vive en la
 * colección `historialAdmin`, aparte de `transactions` a propósito — tiene que sobrevivir
 * aunque el socio afectado se borre después (`eliminarSocio` borra TODO el historial propio
 * del socio; si esto viviera ahí, un admin podría borrar la prueba de lo que hizo con solo
 * borrar al socio). Solo lo escriben las Cloud Functions; solo lo lee el admin de admins.
 */
export interface MovimientoAdmin {
  id: string;
  adminUid: string;
  /** Nombre del admin al momento del movimiento, por si después cambia o se lo borra. */
  adminNombre: string;
  tipo: TipoMovimientoAdmin;
  socioUid: string;
  /** Nombre del socio al momento del movimiento, por la misma razón. */
  socioNombre: string;
  /** Texto legible del movimiento, ej. "Compra por $15.000" o "Ajuste: +500 (motivo)". */
  detalle: string;
  /** Monto en pesos. Solo en movimientos de tipo `compra`. */
  monto: number | null;
  /** Puntos otorgados/descontados. Solo en `compra` y `ajustePuntos`. */
  puntos: number | null;
  /** ISO */
  fecha: string;
}
