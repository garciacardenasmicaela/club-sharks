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
  /** Para ordenar el catálogo en pantalla. */
  orden: number;
}
