import { TierId } from '../models/user.model';

/**
 * Reglas del Club Sharks, en un solo lugar para que ajustar el programa sea cambiar
 * números acá y no lógica repartida por los servicios.
 */

/** Pesos de compra que equivalen a un bloque de puntos y créditos. */
export const PESOS_POR_BLOQUE = 1000;

/**
 * Puntos (y créditos) que otorga cada bloque. $1.000 = 100 puntos, o sea el 10% de la
 * compra. Los dos saldos nacen del mismo número: 1 punto generado = 1 crédito canjeable.
 * A partir de ahí se separan — ver `puntosVigentes` (nivel) vs `puntosDisponibles`
 * (créditos) en user.model.ts.
 */
export const PUNTOS_POR_BLOQUE = 100;

/** Meses de ventana para mantener el nivel en Cobre y Silver. */
export const MESES_VIGENCIA_ESTANDAR = 6;

/**
 * Meses de ventana para Gold y Elite: la exigencia de actividad es más corta que en los
 * niveles bajos, a pedido del cliente — un mayorista Gold/Elite que deja de comprar 3
 * meses ya baja de categoría, no espera los 6 meses que sí tienen Cobre/Silver.
 */
export const MESES_VIGENCIA_ALTO = 3;

/** Días que dura un cupón de canje antes de vencer. */
export const DIAS_VIGENCIA_CUPON = 90;

export interface TierDefinition {
  id: TierId;
  nombre: string;
  /** Puntos acumulados en la ventana de vigencia que hacen falta para alcanzarlo. */
  puntosRequeridos: number;
  /** Descuento fijo en compras, en porcentaje. */
  descuento: number;
  /** Monto de compra hasta el que aplica el descuento; null = sin tope. */
  descuentoTopeMonto: number | null;
  /** Meses sin comprar que tolera antes de bajar de categoría (ver MESES_VIGENCIA_*). */
  mesesVigencia: number;
  beneficios: string[];
}

/** Ordenados de menor a mayor. El resto del código asume ese orden. */
export const TIERS: readonly TierDefinition[] = [
  {
    id: 'cobre',
    nombre: 'Cobre',
    puntosRequeridos: 0,
    descuento: 5,
    descuentoTopeMonto: null,
    mesesVigencia: MESES_VIGENCIA_ESTANDAR,
    beneficios: ['Acceso a la comunidad y sorteos mensuales', '5% de descuento fijo en compras'],
  },
  {
    id: 'silver',
    nombre: 'Silver',
    puntosRequeridos: 50_000,
    descuento: 5,
    descuentoTopeMonto: null,
    mesesVigencia: MESES_VIGENCIA_ESTANDAR,
    beneficios: ['5% de descuento fijo en compras'],
  },
  {
    id: 'gold',
    nombre: 'Gold',
    puntosRequeridos: 300_000,
    descuento: 5,
    descuentoTopeMonto: 500_000,
    mesesVigencia: MESES_VIGENCIA_ALTO,
    beneficios: ['5% de descuento fijo en compras de hasta $500.000'],
  },
  {
    id: 'elite',
    nombre: 'Elite',
    puntosRequeridos: 600_000,
    descuento: 5,
    descuentoTopeMonto: 500_000,
    mesesVigencia: MESES_VIGENCIA_ALTO,
    beneficios: ['5% de descuento fijo en compras de hasta $500.000', 'Atención preferencial'],
  },
] as const;

export const TIER_INICIAL: TierId = 'cobre';

export function tierDef(id: TierId): TierDefinition {
  return TIERS.find((t) => t.id === id) ?? TIERS[0];
}

/** Puntos que otorga una compra de `monto` pesos. */
export function puntosPorCompra(monto: number): number {
  if (!Number.isFinite(monto) || monto <= 0) return 0;
  return Math.floor((monto / PESOS_POR_BLOQUE) * PUNTOS_POR_BLOQUE);
}

/** Nivel que corresponde a los puntos acumulados dentro de la ventana de vigencia. */
export function tierPorPuntos(puntosVigentes: number): TierId {
  let resultado: TierId = TIER_INICIAL;
  for (const tier of TIERS) {
    if (puntosVigentes >= tier.puntosRequeridos) resultado = tier.id;
  }
  return resultado;
}

/** El nivel siguiente, o null si ya está en el tope. */
export function siguienteTier(actual: TierId): TierDefinition | null {
  const i = TIERS.findIndex((t) => t.id === actual);
  return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1] : null;
}

/** Puntos que faltan para el nivel siguiente. 0 si ya está en el tope. */
export function puntosParaSiguienteTier(puntosVigentes: number): number {
  const siguiente = siguienteTier(tierPorPuntos(puntosVigentes));
  return siguiente ? Math.max(0, siguiente.puntosRequeridos - puntosVigentes) : 0;
}

/**
 * Comienzo de la ventana de vigencia contada desde `desde`, según cuántos meses tolera
 * `tierActual` sin comprar (6 en Cobre/Silver, 3 en Gold/Elite). El nivel que importa acá
 * es el ACTUAL del socio, antes de la compra o el recálculo que se esté por aplicar — si
 * ya es Gold, se lo mide con la vara de Gold (3 meses), no con la de su nivel anterior.
 *
 * NO usa `setMonth(getMonth() - meses)` directo: si `desde` cae en un día que el mes
 * destino no tiene (31 de agosto menos 6 meses = "31 de febrero", que no existe), `Date`
 * no lo rechaza — lo desborda al mes siguiente ("3 de marzo"), corriendo la ventana varios
 * días más tarde de lo que corresponde. Como esto corre TODOS LOS DÍAS (recálculo diario
 * en el servidor, y cada compra nueva del lado del cliente), esos días de desborde (fin de
 * agosto/octubre/diciembre/marzo/mayo, según la ventana) afectaban a TODOS los socios de
 * golpe: se les excluían compras recientes de la cuenta de vigentes y podían bajar de
 * nivel sin haber dejado de comprar en el plazo real. Acá se ancla al mes correcto y se
 * recorta el día al último real de ese mes en vez de dejarlo desbordar (mismo criterio que
 * usan date-fns/Luxon para "restar meses": 31 de agosto - 6 meses = 28 (o 29) de febrero).
 */
export function inicioVentanaVigencia(desde: Date = new Date(), tierActual: TierId = TIER_INICIAL): Date {
  const meses = tierDef(tierActual).mesesVigencia;
  const anio = desde.getFullYear();
  const mesDestino = desde.getMonth() - meses;
  const ultimoDiaMesDestino = new Date(anio, mesDestino + 1, 0).getDate();

  return new Date(
    anio,
    mesDestino,
    Math.min(desde.getDate(), ultimoDiaMesDestino),
    desde.getHours(),
    desde.getMinutes(),
    desde.getSeconds(),
    desde.getMilliseconds(),
  );
}
