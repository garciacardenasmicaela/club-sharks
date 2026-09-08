/**
 * Premio del catálogo de canje. Vive en la colección `rewards` y se administra desde el
 * panel, así los costos se ajustan sin tocar código.
 */
export interface Reward {
  id: string;
  nombre: string;
  descripcion: string;
  costoPuntos: number;
  /** Null significa stock ilimitado. */
  stock: number | null;
  activo: boolean;
  /** URL pública en Firebase Storage de la foto del premio. Null si no tiene foto cargada. */
  fotoUrl: string | null;
}
