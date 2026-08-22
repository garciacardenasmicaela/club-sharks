/**
 * Espejo de src/app/core/config/club-rules.ts. No se puede importar directo porque
 * functions/ es un paquete npm aparte del de la app Angular.
 */
export const PESOS_POR_BLOQUE = 1000;
export const PUNTOS_POR_BLOQUE = 100;
export const MESES_VIGENCIA = 6;
export const DIAS_VIGENCIA_CUPON = 90;

/** Descuento del cupón de cumpleaños y cuántos días dura, contados desde el día en que se emite. */
export const DESCUENTO_CUMPLEANOS = 20;
export const DIAS_VIGENCIA_CUPON_CUMPLEANOS = 2;

export type TierId = 'cobre' | 'silver' | 'gold' | 'elite';

export interface TierDefinition {
  id: TierId;
  puntosRequeridos: number;
}

export const TIERS: readonly TierDefinition[] = [
  { id: 'cobre', puntosRequeridos: 0 },
  { id: 'silver', puntosRequeridos: 20_000 },
  { id: 'gold', puntosRequeridos: 60_000 },
  { id: 'elite', puntosRequeridos: 150_000 },
] as const;

export const TIER_INICIAL: TierId = 'cobre';

export function tierPorPuntos(puntosVigentes: number): TierId {
  let resultado: TierId = TIER_INICIAL;
  for (const tier of TIERS) {
    if (puntosVigentes >= tier.puntosRequeridos) resultado = tier.id;
  }
  return resultado;
}

export function inicioVentanaVigencia(desde: Date = new Date()): Date {
  const inicio = new Date(desde);
  inicio.setMonth(inicio.getMonth() - MESES_VIGENCIA);
  return inicio;
}
