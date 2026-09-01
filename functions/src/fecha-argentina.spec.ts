import { describe, expect, it } from 'vitest';
import { aFechaArgentina, finDeDiaArgentina } from './fecha-argentina.js';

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

  it('un click nocturno (21hs-24hs Argentina) del botón manual de cumpleaños ya cruzó medianoche en UTC', () => {
    // El caso real que motivó mover esta función a un módulo compartido: un admin
    // tocando "Ejecutar corrida de hoy" a las 22:00 en Argentina. Sin aFechaArgentina,
    // un new Date().getDate() de Cloud Functions (que corre en UTC) ya daría el día
    // siguiente.
    const clickNocturno = new Date('2026-03-15T01:00:00.000Z'); // 2026-03-14T22:00 ART
    const enArgentina = aFechaArgentina(clickNocturno);

    expect(enArgentina.getUTCMonth()).toBe(2); // marzo
    expect(enArgentina.getUTCDate()).toBe(14);
  });
});

describe('finDeDiaArgentina', () => {
  it('devuelve la medianoche (23:59:59.999) de Argentina, no de UTC', () => {
    // 2026-06-15T12:00 UTC = 2026-06-15T09:00 ART. "Hoy + 0 días" en Argentina termina a
    // las 23:59:59.999 ART = 2026-06-16T02:59:59.999 UTC.
    const fin = finDeDiaArgentina(new Date('2026-06-15T12:00:00.000Z'), 0);
    expect(fin.toISOString()).toBe('2026-06-16T02:59:59.999Z');
  });

  it('el cupón de cumpleaños emitido de noche vence al final del día correcto, no 3 horas antes', () => {
    // El bug real: emitido a las 22:00 ART (2026-03-15T01:00 UTC), "vigente hoy y 2 días
    // más" tiene que valer hasta el final del 17/03 en Argentina, no del 16/03 a las 20:59
    // (que es lo que daba un setHours(23,59,59) corriendo en UTC).
    const emitido = new Date('2026-03-15T01:00:00.000Z'); // 2026-03-14T22:00 ART
    const vencimiento = finDeDiaArgentina(emitido, 2);

    // 2026-03-16T23:59:59.999 ART = 2026-03-17T02:59:59.999 UTC
    expect(vencimiento.toISOString()).toBe('2026-03-17T02:59:59.999Z');

    // Y sobre todo: un socio tratando de usarlo a las 21:00 ART del último día válido
    // (16/03) no lo tiene que encontrar vencido.
    const intentoUso = new Date('2026-03-17T00:00:00.000Z'); // 2026-03-16T21:00 ART
    expect(intentoUso < vencimiento).toBe(true);
  });
});
