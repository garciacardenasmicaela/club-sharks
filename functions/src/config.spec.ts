import { describe, expect, it } from 'vitest';
import { inicioVentanaVigencia, tierDef, tierPorPuntos } from './config.js';

describe('tierPorPuntos', () => {
  it('arranca en cobre con cero puntos', () => {
    expect(tierPorPuntos(0)).toBe('cobre');
  });

  it('sube de nivel justo al llegar al umbral, no antes', () => {
    expect(tierPorPuntos(49_999)).toBe('cobre');
    expect(tierPorPuntos(50_000)).toBe('silver');
    expect(tierPorPuntos(299_999)).toBe('silver');
    expect(tierPorPuntos(300_000)).toBe('gold');
    expect(tierPorPuntos(599_999)).toBe('gold');
    expect(tierPorPuntos(600_000)).toBe('elite');
  });

  it('se queda en elite aunque haya muchos más puntos', () => {
    expect(tierPorPuntos(5_000_000)).toBe('elite');
  });
});

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses para Cobre/Silver (o sin especificar nivel)', () => {
    const fecha = new Date('2026-08-22T00:00:00.000Z');
    expect(inicioVentanaVigencia(fecha).toISOString().slice(0, 10)).toBe('2026-02-22');
    expect(inicioVentanaVigencia(fecha, 'silver').toISOString().slice(0, 10)).toBe('2026-02-22');
  });

  it('retrocede solo 3 meses para Gold/Elite', () => {
    const fecha = new Date('2026-08-22T00:00:00.000Z');
    expect(inicioVentanaVigencia(fecha, 'gold').toISOString().slice(0, 10)).toBe('2026-05-22');
    expect(inicioVentanaVigencia(fecha, 'elite').toISOString().slice(0, 10)).toBe('2026-05-22');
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

describe('tierDef', () => {
  it('la ventana de permanencia es de 6 meses en Cobre/Silver y de 3 en Gold/Elite', () => {
    expect(tierDef('cobre').mesesVigencia).toBe(6);
    expect(tierDef('silver').mesesVigencia).toBe(6);
    expect(tierDef('gold').mesesVigencia).toBe(3);
    expect(tierDef('elite').mesesVigencia).toBe(3);
  });
});
