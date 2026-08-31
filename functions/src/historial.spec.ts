import { describe, expect, it } from 'vitest';
import { aFechaArgentina } from './historial.js';

describe('aFechaArgentina', () => {
  it('resta las 3 horas de diferencia con UTC', () => {
    const resultado = aFechaArgentina(new Date('2026-06-15T12:00:00.000Z'));
    expect(resultado.toISOString()).toBe('2026-06-15T09:00:00.000Z');
  });

  it('una compra de después de medianoche UTC del 1° de enero, pero todavía 31/12 en Argentina, no salta de año', () => {
    // 2026-01-01T01:00 UTC = 2025-12-31T22:00 en Argentina (UTC-3): sin esta corrección,
    // getUTCMonth() la contaba en enero del año siguiente en vez de diciembre.
    const compra = new Date('2026-01-01T01:00:00.000Z');
    const enArgentina = aFechaArgentina(compra);

    expect(enArgentina.getUTCFullYear()).toBe(2025);
    expect(enArgentina.getUTCMonth()).toBe(11); // diciembre, 0-indexado
    expect(enArgentina.getUTCDate()).toBe(31);
  });

  it('una compra bien entrada la noche del 1° de enero (hora Argentina) sí cae en el año nuevo', () => {
    // 2026-01-01T05:00 UTC = 2026-01-01T02:00 en Argentina: ya es año nuevo en los dos husos.
    const compra = new Date('2026-01-01T05:00:00.000Z');
    const enArgentina = aFechaArgentina(compra);

    expect(enArgentina.getUTCFullYear()).toBe(2026);
    expect(enArgentina.getUTCMonth()).toBe(0); // enero
    expect(enArgentina.getUTCDate()).toBe(1);
  });
});
