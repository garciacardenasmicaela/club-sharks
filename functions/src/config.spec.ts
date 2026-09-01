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
    // Nada de aproximar 6 meses en milisegundos (28 a 31 días por mes: el margen de
    // tolerancia terminaba dependiendo de en qué 6 meses del año cayera "hoy" al correr
    // el test — llegó a fallar el día que le tocó un semestre de 184 días). Repetimos la
    // misma cuenta que hace la función (restar 6 meses vía setMonth) y comparamos con
    // eso, con apenas unos segundos de margen por el tiempo que tarda en correr el test.
    const esperado = new Date();
    esperado.setMonth(esperado.getMonth() - 6);

    const inicio = inicioVentanaVigencia();

    expect(Math.abs(inicio.getTime() - esperado.getTime())).toBeLessThan(5_000);
  });
});
