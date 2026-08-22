export type TransactionType = 'compra' | 'canje' | 'ajuste' | 'cumpleanos';

/**
 * Movimiento de puntos. Vive en la colección `transactions` y es la fuente de verdad:
 * los contadores del socio son un cache de lo que dicen estos documentos.
 */
export interface Transaction {
  id: string;
  uid: string;
  tipo: TransactionType;
  /** Monto abonado en pesos. Solo en las de tipo `compra`. */
  monto: number | null;
  /** Positivo si suma puntos, negativo si los descuenta (canje). */
  puntos: number;
  descripcion: string;
  /** uid del operador de caja que la registró. Null si la generó el sistema. */
  operadorUid: string | null;
  /** ISO */
  fecha: string;
}
