export type CategoriaComercio =
  | 'gimnasio'
  | 'nutricion'
  | 'preparador_fisico'
  | 'gastronomia'
  | 'otro';

export const CATEGORIAS_COMERCIO: { id: CategoriaComercio; nombre: string }[] = [
  { id: 'gimnasio', nombre: 'Gimnasio' },
  { id: 'nutricion', nombre: 'Centro de nutrición' },
  { id: 'preparador_fisico', nombre: 'Preparador físico' },
  { id: 'gastronomia', nombre: 'Gastronomía saludable' },
  { id: 'otro', nombre: 'Otro' },
];

/**
 * Comercio afiliado al club (gimnasios, centros de nutrición, preparadores físicos,
 * locales gastronómicos). Vive en la colección `comercios`. El beneficio (`beneficio`) es
 * texto libre, por ejemplo "15% OFF" o "2x1 los martes", para no atarlo a la lógica de
 * puntos del club.
 */
export interface Comercio {
  id: string;
  nombre: string;
  categoria: CategoriaComercio;
  descripcion: string;
  beneficio: string;
  direccion: string;
  contacto: string;
  activo: boolean;
  /** URL pública en Firebase Storage de la foto del comercio (o su logo). Null si no tiene. */
  fotoUrl: string | null;
}
