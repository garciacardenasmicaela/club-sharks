export type CouponStatus = 'disponible' | 'usado' | 'vencido';

/** `premio`: canje del catálogo por puntos. `cumpleanos`: descuento fijo del día del cumpleaños. */
export type CouponTipo = 'premio' | 'cumpleanos';

/**
 * Código único que genera un canje o un regalo de cumpleaños. Vive en la colección
 * `coupons`, con el código como id del documento para que la caja pueda validarlo con una
 * sola lectura. Lo emiten las Cloud Functions `canjearPremio` y `cumpleanosDiario`.
 */
export interface Coupon {
  /** El código en sí, por ejemplo `SHARK-89X2`. También es el id del documento. */
  codigo: string;
  uid: string;
  socioNombre: string;
  tipo: CouponTipo;
  /** Solo en cupones de tipo `premio`. */
  rewardId: string | null;
  /** Copia del nombre del premio al momento del canje, para que el historial no cambie
   * si después se edita el catálogo. */
  rewardNombre: string | null;
  costoPuntos: number | null;
  /** Solo en cupones de tipo `cumpleanos`. */
  descuentoPorcentaje: number | null;
  estado: CouponStatus;
  /** ISO */
  creadoEn: string;
  /** ISO */
  vencimiento: string;
  /** ISO. Null mientras no se haya quemado. */
  usadoEn: string | null;
  /** uid del operador que lo quemó en caja. */
  usadoPorUid: string | null;
}
