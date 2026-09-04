import { beforeEach, describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { ajustarPuntos, sumarPuntosVigentes } = await import('./puntos.js');

function fechaISO(diasAtras: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - diasAtras);
  return fecha.toISOString();
}

async function crearSocio(uid: string, datos: Partial<Record<string, unknown>> = {}) {
  await firestoreFalso.collection('users').doc(uid).set({
    uid,
    puntosDisponibles: 0,
    puntosHistoricos: 0,
    puntosVigentes: 0,
    tier: 'cobre',
    ...datos,
  });
}

describe('ajustarPuntos', () => {
  beforeEach(() => {
    // El fake no tiene reset propio: se recrean las colecciones relevantes por test
    // limpiando a mano el store interno vía un socio con uid único por test alcanza,
    // pero para "transactions" (compartida entre tests) hace falta un uid distinto en
    // cada caso para que sumarPuntosVigentes no vea transacciones de otro test.
  });

  it('suma puntos disponibles, históricos y vigentes, y deja registrada la transacción', async () => {
    const uid = 'socio-suma-1';
    await crearSocio(uid);

    await ajustarPuntos(uid, 5000, 'Ajuste de prueba', 'operador-1');

    const ficha = await firestoreFalso.collection('users').doc(uid).get();
    expect(ficha.data()).toMatchObject({ puntosDisponibles: 5000, puntosHistoricos: 5000, puntosVigentes: 5000 });

    const transacciones = await firestoreFalso.collection('transactions').where('uid', '==', uid).get();
    expect(transacciones.size).toBe(1);
    expect(transacciones.docs[0].data()).toMatchObject({
      uid,
      tipo: 'ajuste',
      puntos: 5000,
      descripcion: 'Ajuste de prueba',
      operadorUid: 'operador-1',
    });
  });

  it('un ajuste negativo no deja puntosHistoricos en negativo (histórico nunca baja)', async () => {
    const uid = 'socio-historico-1';
    await crearSocio(uid, { puntosHistoricos: 1000, puntosDisponibles: 1000 });

    await ajustarPuntos(uid, -300, 'Corrección', null);

    const ficha = await firestoreFalso.collection('users').doc(uid).get();
    // El histórico no se resta: Math.max(0, socio.puntosHistoricos + Math.max(0, puntos))
    // con puntos negativo suma 0, así que queda igual que antes.
    expect(ficha.data()?.['puntosHistoricos']).toBe(1000);
  });

  it('rechaza un ajuste que dejaría los puntos disponibles en negativo', async () => {
    const uid = 'socio-rechazo-1';
    await crearSocio(uid, { puntosDisponibles: 100 });

    await expect(ajustarPuntos(uid, -500, 'Demasiado', null)).rejects.toThrow(
      'El socio no tiene puntos suficientes para ese ajuste.',
    );

    const ficha = await firestoreFalso.collection('users').doc(uid).get();
    expect(ficha.data()?.['puntosDisponibles']).toBe(100);
    const transacciones = await firestoreFalso.collection('transactions').where('uid', '==', uid).get();
    expect(transacciones.size).toBe(0);
  });

  it('rechaza el ajuste si el socio no existe', async () => {
    await expect(ajustarPuntos('no-existe', 100, 'x', null)).rejects.toThrow('No se encontró la ficha del socio.');
  });

  it('recalcula el tier cuando los puntos vigentes cruzan un umbral', async () => {
    const uid = 'socio-tier-1';
    await crearSocio(uid, { puntosVigentes: 49_000 });
    // puntosVigentes en la ficha es solo el último valor calculado — sumarPuntosVigentes
    // no lo lee, recalcula desde transactions. Para simular "ya tenía 49.000 vigentes"
    // hace falta una transacción real que los sume.
    await firestoreFalso.collection('transactions').add({ uid, puntos: 49_000, fecha: fechaISO(10) });

    await ajustarPuntos(uid, 5000, 'Compra grande', 'operador-1');

    const ficha = await firestoreFalso.collection('users').doc(uid).get();
    expect(ficha.data()?.['puntosVigentes']).toBe(54_000);
    expect(ficha.data()?.['tier']).toBe('silver');
  });

  // Bug real: sumarPuntosVigentes se leía ANTES de abrir la transacción, con una query
  // suelta contra Firestore — un ajuste concurrente sobre el mismo socio entre esa lectura
  // y el commit de la transacción podía dejar puntosVigentes calculado sobre datos viejos.
  // Ahora esa lectura vive DENTRO de la transacción (recibe `tx`); este test verifica que
  // sumarPuntosVigentes efectivamente USA la transacción que se le pasa, no una lectura
  // suelta aparte, espiando el método get() del tx.
  it('sumarPuntosVigentes con un tx dado lee a través de esa transacción, no de una query suelta', async () => {
    const uid = 'socio-tx-1';
    const inicio = fechaISO(10);
    await firestoreFalso.collection('transactions').add({ uid, puntos: 300, fecha: inicio });

    const getEspiado = vi.fn(async (refOQuery: { get: () => Promise<unknown> }) => refOQuery.get());
    const txFalso = { get: getEspiado } as never;

    const total = await sumarPuntosVigentes(uid, 'cobre', new Date(), txFalso);

    expect(total).toBe(300);
    expect(getEspiado).toHaveBeenCalledTimes(1);
  });

  it('solo cuenta puntos ganados dentro de la ventana de vigencia, no los canjes ni lo viejo', async () => {
    const uid = 'socio-ventana-1';
    await crearSocio(uid);
    // Vigente (hace 10 días): suma.
    await firestoreFalso.collection('transactions').add({ uid, puntos: 1000, fecha: fechaISO(10) });
    // Canje (puntos negativos): no suma, aunque esté vigente.
    await firestoreFalso.collection('transactions').add({ uid, puntos: -200, fecha: fechaISO(5) });
    // Muy viejo (más de 6 meses, fuera de la ventana Cobre): no suma.
    await firestoreFalso.collection('transactions').add({ uid, puntos: 5000, fecha: fechaISO(400) });

    await ajustarPuntos(uid, 500, 'Ajuste chico', null);

    const ficha = await firestoreFalso.collection('users').doc(uid).get();
    // 1000 (vigente) + 500 (este ajuste) = 1500. Ni el canje ni la compra vieja entran.
    expect(ficha.data()?.['puntosVigentes']).toBe(1500);
  });
});
