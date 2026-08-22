export type TierId = 'cobre' | 'silver' | 'gold' | 'elite';

export type UserRole = 'socio' | 'admin';

/**
 * Ficha del socio. Vive en la colección `users`, con el uid de Firebase Auth como id
 * del documento.
 *
 * Sobre los tres contadores de puntos:
 * - `puntosDisponibles` es el saldo canjeable (ganados menos canjeados).
 * - `puntosVigentes` es lo acumulado en los últimos 6 meses y es lo que define el nivel.
 * - `puntosHistoricos` es el total ganado desde siempre, solo informativo.
 */
export interface AppUser {
  uid: string;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  /** ISO `YYYY-MM-DD`. Se guarda como string para que el cumpleaños no dependa de la zona horaria. */
  fechaNacimiento: string;
  email: string;
  role: UserRole;
  tier: TierId;
  puntosDisponibles: number;
  puntosVigentes: number;
  puntosHistoricos: number;
  emailVerificado: boolean;
  /** ISO. Null hasta la primera compra. Con esto se aplica la regla de los 6 meses. */
  ultimaCompra: string | null;
  /** ISO */
  creadoEn: string;
  /** Alta hecha por caja en vez de auto-registro web. */
  altaEnCaja: boolean;
  activo: boolean;
}

/** Datos que carga el socio en el registro web. */
export interface RegistroData {
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  fechaNacimiento: string;
  email: string;
  password: string;
}

export function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}
