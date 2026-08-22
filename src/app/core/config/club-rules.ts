import { TierId } from '../models/user.model';

/**
 * Reglas del Club Sharks, en un solo lugar para que ajustar el programa sea cambiar
 * números acá y no lógica repartida por los servicios.
 */

/** Pesos de compra que equivalen a un bloque de puntos. */
export const PESOS_POR_BLOQUE = 1000;

/** Puntos que otorga cada bloque. $1.000 = 100 puntos, o sea el 10% de la compra. */
export const PUNTOS_POR_BLOQUE = 100;

/** Meses de la ventana que define el nivel y la regla de permanencia. */
export const MESES_VIGENCIA = 6;

/** Días que dura un cupón de canje antes de vencer. */
export const DIAS_VIGENCIA_CUPON = 90;

export interface TierDefinition {
  id: TierId;
  nombre: string;
  /** Puntos acumulados en la ventana de vigencia que hacen falta para alcanzarlo. */
  puntosRequeridos: number;
  /** Descuento fijo en todas las compras, en porcentaje. */
  descuento: number;
  beneficios: string[];
}

/** Ordenados de menor a mayor. El resto del código asume ese orden. */
export const TIERS: readonly TierDefinition[] = [
  {
    id: 'cobre',
    nombre: 'Cobre',
    puntosRequeridos: 0,
    descuento: 0,
    beneficios: ['Acceso a promociones generales', 'Participación en sorteos mensuales'],
  },
  {
    id: 'silver',
    nombre: 'Silver',
    puntosRequeridos: 20_000,
    descuento: 5,
    beneficios: ['5% OFF fijo en todas tus compras', 'Promociones y sorteos'],
  },
  {
    id: 'gold',
    nombre: 'Gold',
    puntosRequeridos: 60_000,
    descuento: 10,
    beneficios: ['10% OFF fijo en todas tus compras', 'Envíos bonificados'],
  },
  {
    id: 'elite',
    nombre: 'Elite',
    puntosRequeridos: 150_000,
    descuento: 15,
    beneficios: ['15% OFF fijo en todas tus compras', 'Envíos gratis', 'Atención prioritaria'],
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

/** Comienzo de la ventana de vigencia contada desde `desde`. */
export function inicioVentanaVigencia(desde: Date = new Date()): Date {
  const inicio = new Date(desde);
  inicio.setMonth(inicio.getMonth() - MESES_VIGENCIA);
  return inicio;
}
