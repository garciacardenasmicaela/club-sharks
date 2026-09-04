/**
 * Espejo de src/app/core/config/club-rules.ts. No se puede importar directo porque
 * functions/ es un paquete npm aparte del de la app Angular.
 */
export const PESOS_POR_BLOQUE = 1000;
export const PUNTOS_POR_BLOQUE = 100;

/** Meses de ventana para mantener el nivel en Cobre y Silver. */
export const MESES_VIGENCIA_ESTANDAR = 6;

/** Meses de ventana para Gold y Elite: exigencia de actividad más corta que en los niveles bajos. */
export const MESES_VIGENCIA_ALTO = 3;

export const DIAS_VIGENCIA_CUPON = 90;

/** Descuento del cupón de cumpleaños y cuántos días dura, contados desde el día en que se emite. */
export const DESCUENTO_CUMPLEANOS = 20;
export const DIAS_VIGENCIA_CUPON_CUMPLEANOS = 2;

export type TierId = 'cobre' | 'silver' | 'gold' | 'elite';

export interface TierDefinition {
  id: TierId;
  puntosRequeridos: number;
  /** Meses sin comprar que tolera antes de bajar de categoría. */
  mesesVigencia: number;
}

export const TIERS: readonly TierDefinition[] = [
  { id: 'cobre', puntosRequeridos: 0, mesesVigencia: MESES_VIGENCIA_ESTANDAR },
  { id: 'silver', puntosRequeridos: 50_000, mesesVigencia: MESES_VIGENCIA_ESTANDAR },
  { id: 'gold', puntosRequeridos: 300_000, mesesVigencia: MESES_VIGENCIA_ALTO },
  { id: 'elite', puntosRequeridos: 600_000, mesesVigencia: MESES_VIGENCIA_ALTO },
] as const;

export const TIER_INICIAL: TierId = 'cobre';

export function tierDef(id: TierId): TierDefinition {
  return TIERS.find((t) => t.id === id) ?? TIERS[0];
}

export function tierPorPuntos(puntosVigentes: number): TierId {
  let resultado: TierId = TIER_INICIAL;
  for (const tier of TIERS) {
    if (puntosVigentes >= tier.puntosRequeridos) resultado = tier.id;
  }
  return resultado;
}

/**
 * Comienzo de la ventana de vigencia contada desde `desde`, según cuántos meses tolera
 * `tierActual` sin comprar (espejo de club-rules.ts del lado de la app — ver el comentario
 * ahí sobre por qué NO se usa `setMonth(getMonth() - meses)` directo: desborda los días que
 * el mes destino no tiene, ej. 31 de agosto - 6 meses = "3 de marzo" en vez de 28/29 de
 * febrero. Acá corre en `recalcularVigenciaDiaria`, TODOS los días, así que ese desborde
 * afectaba a todos los socios activos de golpe en los días de fin de mes donde pasaba).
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
