import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { calcularHistorialReal } = await import('./historial.js');

let idTx = 0;
async function crearTransaccion(datos: {
  uid?: string;
  tipo?: 'compra' | 'canje' | 'ajuste' | 'cumpleanos';
  monto?: number | null;
  puntos?: number;
  fecha: string;
}) {
  await firestoreFalso
    .collection('transactions')
    .doc(`tx-${++idTx}`)
    .set({
      uid: datos.uid ?? 'socio-1',
      tipo: datos.tipo ?? 'compra',
      monto: datos.monto ?? null,
      puntos: datos.puntos ?? 0,
      descripcion: 'test',
      operadorUid: null,
      fecha: datos.fecha,
    });
}

let idCupon = 0;
async function crearCupon(datos: { creadoEn: string; estado?: 'disponible' | 'usado' | 'vencido' }) {
  await firestoreFalso
    .collection('coupons')
    .doc(`cupon-${++idCupon}`)
    .set({
      codigo: `C${++idCupon}`,
      uid: 'socio-1',
      socioNombre: 'Test',
      tipo: 'premio',
      rewardId: 'r1',
      rewardNombre: 'Premio',
      costoPuntos: 100,
      descuentoPorcentaje: null,
      estado: datos.estado ?? 'disponible',
      creadoEn: datos.creadoEn,
      vencimiento: datos.creadoEn,
      usadoEn: null,
      usadoPorUid: null,
    });
}

let idUser = 0;
async function crearAlta(creadoEn: string) {
  await firestoreFalso
    .collection('users')
    .doc(`user-${++idUser}`)
    .set({ uid: `user-${idUser}`, role: 'socio', creadoEn });
}

describe('calcularHistorialReal', () => {
  it('sin ninguna compra, factura 0 y el ticket promedio es 0 (no NaN)', async () => {
    const h = await calcularHistorialReal(2030);

    expect(h.anio).toBe(2030);
    expect(h.facturacionTotal).toBe(0);
    expect(h.comprasTotales).toBe(0);
    expect(h.ticketPromedio).toBe(0);
    expect(h.esEjemplo).toBe(false);
    expect(h.facturacionPorMes).toHaveLength(12);
    expect(h.facturacionPorMes.every((m) => m.total === 0)).toBe(true);
  });

  it('suma la facturación y cuenta las compras, dejando afuera canjes y ajustes', async () => {
    await crearTransaccion({ tipo: 'compra', monto: 10_000, fecha: '2031-03-15T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'compra', monto: 20_000, fecha: '2031-03-20T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'canje', monto: null, puntos: -500, fecha: '2031-03-16T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'ajuste', monto: null, puntos: 1000, fecha: '2031-03-17T15:00:00.000Z' });

    const h = await calcularHistorialReal(2031);

    expect(h.comprasTotales).toBe(2);
    expect(h.facturacionTotal).toBe(30_000);
    expect(h.ticketPromedio).toBe(15_000);
  });

  it('puntosOtorgados suma TODO punto positivo (compras, ajustes, cumpleaños), no solo compras', async () => {
    await crearTransaccion({ tipo: 'compra', monto: 5000, puntos: 500, fecha: '2032-05-01T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'ajuste', puntos: 200, fecha: '2032-05-02T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'cumpleanos', puntos: 1000, fecha: '2032-05-03T15:00:00.000Z' });
    await crearTransaccion({ tipo: 'canje', puntos: -300, fecha: '2032-05-04T15:00:00.000Z' }); // negativo: no suma

    const h = await calcularHistorialReal(2032);

    expect(h.puntosOtorgados).toBe(500 + 200 + 1000);
  });

  // Bug que este test evita reintroducir: sin pasar por aFechaArgentina (UTC-3), una compra
  // hecha después de las 21:00 hora Argentina cae en el UTC del día (y potencialmente año)
  // siguiente, y una hecha antes de las 03:00 hora Argentina cae en el UTC del día anterior
  // — ambos casos corren el riesgo real de contarse en el mes o el año equivocado.
  it('agrupa por mes según la hora de Argentina (UTC-3), no UTC', async () => {
    // 31 de enero 23:30 hora Argentina = 1 de febrero 02:30 UTC: tiene que quedar en enero.
    await crearTransaccion({ tipo: 'compra', monto: 1000, fecha: '2033-02-01T02:30:00.000Z' });
    // 1 de marzo 00:30 hora Argentina = 1 de marzo 03:30 UTC: tiene que quedar en marzo, no febrero.
    await crearTransaccion({ tipo: 'compra', monto: 2000, fecha: '2033-03-01T03:30:00.000Z' });

    const h = await calcularHistorialReal(2033);

    expect(h.facturacionPorMes[0]).toMatchObject({ mes: 1, total: 1000 }); // enero
    expect(h.facturacionPorMes[1]).toMatchObject({ mes: 2, total: 0 }); // febrero: nada
    expect(h.facturacionPorMes[2]).toMatchObject({ mes: 3, total: 2000 }); // marzo
  });

  // Bug que este test evita reintroducir: el corte de año en UTC puro (2034-01-01T00:00Z)
  // en vez del corte real de medianoche Argentina (2034-01-01T03:00Z) dejaría afuera del
  // año 2034 una compra hecha la madrugada del 1° de enero hora Argentina.
  it('el corte de año es medianoche Argentina, no medianoche UTC', async () => {
    // 1° de enero de 2034, 00:30 hora Argentina = 2034-01-01T03:30Z: es del año 2034.
    await crearTransaccion({ tipo: 'compra', monto: 100, fecha: '2034-01-01T03:30:00.000Z' });
    // 31 de diciembre de 2033, 23:30 hora Argentina = 2034-01-01T02:30Z: es del año 2033, NO 2034.
    await crearTransaccion({ tipo: 'compra', monto: 200, fecha: '2034-01-01T02:30:00.000Z' });

    const h2034 = await calcularHistorialReal(2034);

    expect(h2034.comprasTotales).toBe(1);
    expect(h2034.facturacionTotal).toBe(100);
  });

  it('cuenta las altas del año (usuarios creados en el rango) y los cupones (emitidos/usados)', async () => {
    await crearAlta('2035-06-01T15:00:00.000Z');
    await crearAlta('2035-11-01T15:00:00.000Z');
    await crearAlta('2036-01-01T15:00:00.000Z'); // otro año: no cuenta

    await crearCupon({ creadoEn: '2035-06-01T15:00:00.000Z', estado: 'usado' });
    await crearCupon({ creadoEn: '2035-06-02T15:00:00.000Z', estado: 'disponible' });
    await crearCupon({ creadoEn: '2036-06-02T15:00:00.000Z', estado: 'usado' }); // otro año: no cuenta

    const h = await calcularHistorialReal(2035);

    expect(h.altasDelAnio).toBe(2);
    expect(h.cuponesEmitidos).toBe(2);
    expect(h.cuponesUsados).toBe(1);
  });

  it('nunca queda marcado como ejemplo', async () => {
    const h = await calcularHistorialReal(2037);
    expect(h.esEjemplo).toBe(false);
    expect(h.generadoEn).toBeTruthy();
  });
});
