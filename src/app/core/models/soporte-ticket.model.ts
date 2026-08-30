/** Caso de soporte creado por un socio logueado desde el portal. Solo lo crea el servidor. */
export interface SoporteTicket {
  id: string;
  uid: string;
  nombre: string;
  email: string;
  tipo: string | null;
  asunto: string;
  sucursal: string | null;
  dispositivo: string | null;
  detalle: string;
  estado: 'abierto' | 'resuelto';
  /** ISO */
  creadoEn: string;
}
