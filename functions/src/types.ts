import { TierId } from './config.js';

export type UserRole = 'socio' | 'admin';

export interface AppUser {
  uid: string;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  fechaNacimiento: string;
  email: string;
  role: UserRole;
  tier: TierId;
  puntosDisponibles: number;
  puntosVigentes: number;
  puntosHistoricos: number;
  emailVerificado: boolean;
  ultimaCompra: string | null;
  creadoEn: string;
  altaEnCaja: boolean;
  activo: boolean;
  /** "Admin de admins": ver el comentario largo en el modelo del cliente (user.model.ts). */
  superAdmin?: boolean;
}

export interface Reward {
  id: string;
  nombre: string;
  descripcion: string;
  costoPuntos: number;
  stock: number | null;
  activo: boolean;
  orden: number;
}

export type CouponStatus = 'disponible' | 'usado' | 'vencido';
export type CouponTipo = 'premio' | 'cumpleanos';

export interface Coupon {
  codigo: string;
  uid: string;
  socioNombre: string;
  tipo: CouponTipo;
  /** Solo en cupones de tipo `premio`. */
  rewardId: string | null;
  rewardNombre: string | null;
  costoPuntos: number | null;
  /** Solo en cupones de tipo `cumpleanos`. */
  descuentoPorcentaje: number | null;
  estado: CouponStatus;
  creadoEn: string;
  vencimiento: string;
  usadoEn: string | null;
  usadoPorUid: string | null;
}

export type TransactionType = 'compra' | 'canje' | 'ajuste' | 'cumpleanos';

export interface Transaction {
  id: string;
  uid: string;
  tipo: TransactionType;
  monto: number | null;
  puntos: number;
  descripcion: string;
  operadorUid: string | null;
  fecha: string;
}

export type CampaignStatus = 'borrador' | 'enviada';

export interface Campaign {
  id: string;
  asunto: string;
  cuerpo: string;
  tiersDestino: TierId[];
  estado: CampaignStatus;
  destinatarios: number;
  creadaEn: string;
  enviadaEn: string | null;
}

export type TipoMovimientoAdmin =
  | 'compra'
  | 'ajustePuntos'
  | 'activarSocio'
  | 'desactivarSocio'
  | 'eliminarSocio';

/**
 * Un movimiento de auditoría de un admin. Vive en `historialAdmin`, aparte de
 * `transactions` — ver el comentario largo en el modelo del cliente
 * (movimiento-admin.model.ts) sobre por qué tiene que sobrevivir al borrado del socio.
 */
export interface MovimientoAdmin {
  id: string;
  adminUid: string;
  adminNombre: string;
  tipo: TipoMovimientoAdmin;
  socioUid: string;
  socioNombre: string;
  detalle: string;
  monto: number | null;
  puntos: number | null;
  fecha: string;
}

export interface BirthdayRun {
  fecha: string;
  socios: string[];
  puntosPorSocio: number;
  ejecutadaEn: string;
}

export interface ClubSettings {
  lema: string;
  puntosCumpleanos: number;
  actualizadoEn: string;
}

export const SETTINGS_POR_DEFECTO: ClubSettings = {
  lema: '',
  puntosCumpleanos: 1000,
  actualizadoEn: new Date(0).toISOString(),
};

/**
 * Cierre anual: un resumen por año en vez de tener que escanear todo el histórico de
 * `transactions` cada vez que se quiere ver cómo vino un año anterior. Vive en
 * `historialAnual/{anio}`, con el año (como string) de id del documento.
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
