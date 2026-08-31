import { describe, expect, it } from 'vitest';
import { inicioVentanaVigencia, tierPorPuntos } from './config.js';

describe('tierPorPuntos', () => {
  it('arranca en cobre con cero puntos', () => {
    expect(tierPorPuntos(0)).toBe('cobre');
  });

  it('sube de nivel justo al llegar al umbral, no antes', () => {
    expect(tierPorPuntos(19_999)).toBe('cobre');
    expect(tierPorPuntos(20_000)).toBe('silver');
    expect(tierPorPuntos(59_999)).toBe('silver');
    expect(tierPorPuntos(60_000)).toBe('gold');
    expect(tierPorPuntos(149_999)).toBe('gold');
    expect(tierPorPuntos(150_000)).toBe('elite');
  });

  it('se queda en elite aunque haya muchos más puntos', () => {
    expect(tierPorPuntos(1_000_000)).toBe('elite');
  });
});

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses desde la fecha dada', () => {
    const inicio = inicioVentanaVigencia(new Date('2026-08-22T00:00:00.000Z'));
    expect(inicio.toISOString().slice(0, 10)).toBe('2026-02-22');
  });

  it('usa la fecha actual si no se pasa ninguna', () => {
    const antes = Date.now();
    const inicio = inicioVentanaVigencia();
    const despues = Date.now();
    // Sin mockear el reloj: solo verificamos que cae en la ventana [antes, después] menos 6 meses,
    // dentro de un margen amplio para no depender de en qué día del mes corre el test.
    const seisMesesMs = 6 * 30 * 24 * 60 * 60 * 1000;
    expect(inicio.getTime()).toBeGreaterThan(antes - seisMesesMs - 3 * 24 * 60 * 60 * 1000);
    expect(inicio.getTime()).toBeLessThan(despues - seisMesesMs + 3 * 24 * 60 * 60 * 1000);
  });
});
