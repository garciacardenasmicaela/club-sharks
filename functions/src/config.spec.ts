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

/**
 * `inicioVentanaVigencia` trabaja con getters/setters LOCALES (getMonth, getDate, etc.).
 * En producción esto corre en el huso UTC de Cloud Functions, pero para que estos tests
 * den lo mismo sin importar en qué huso corra la máquina que los ejecuta (CI, la laptop de
 * quien sea), las fechas de entrada se arman con el constructor local de Date (año, mes,
 * día — no un string ISO con 'Z') y los resultados se leen con esos mismos getters
 * locales, en vez de con toISOString(): así no hay ninguna conversión UTC de por medio que
 * pueda mover el día de un lado y no del otro.
 */
function fechaLocal(anio: number, mes1indexado: number, dia: number, hora = 0, min = 0, seg = 0, ms = 0): Date {
  return new Date(anio, mes1indexado - 1, dia, hora, min, seg, ms);
}

function comoYMD(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses para Cobre/Silver (o sin especificar nivel)', () => {
    const fecha = fechaLocal(2026, 8, 22);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2026-02-22');
    expect(comoYMD(inicioVentanaVigencia(fecha, 'silver'))).toBe('2026-02-22');
  });

  it('retrocede solo 3 meses para Gold/Elite', () => {
    const fecha = fechaLocal(2026, 8, 22);
    expect(comoYMD(inicioVentanaVigencia(fecha, 'gold'))).toBe('2026-05-22');
    expect(comoYMD(inicioVentanaVigencia(fecha, 'elite'))).toBe('2026-05-22');
  });

  // Bug real: `setMonth(getMonth() - meses)` sin más desborda al mes siguiente cuando el
  // destino no tiene ese día (31 de agosto - 6 meses = "3 de marzo" en vez de 28 de
  // febrero). Como `sumarPuntosVigentes` corre TODOS los días vía `recalcularVigenciaDiaria`,
  // esto afectaba a todos los socios activos de golpe en los días de desborde.
  it('31 de agosto menos 6 meses es el 28 de febrero, no el 3 de marzo', () => {
    const fecha = fechaLocal(2026, 8, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2026-02-28');
  });

  it('en año bisiesto, el mismo caso cae el 29 de febrero', () => {
    const fecha = fechaLocal(2024, 8, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2024-02-29');
  });

  it('31 de mayo menos 3 meses (Gold/Elite) es el 28 de febrero, no desborda a marzo', () => {
    const fecha = fechaLocal(2026, 5, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha, 'gold'))).toBe('2026-02-28');
  });

  it('cruza de año correctamente: 15 de febrero menos 6 meses es 15 de agosto del año anterior', () => {
    const fecha = fechaLocal(2026, 2, 15);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2025-08-15');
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
