import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { recalcularVigenciaTodos } = await import('./recalculo.js');

function fechaISO(diasAtras: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - diasAtras);
  return fecha.toISOString();
}

async function crearSocio(uid: string, datos: Partial<Record<string, unknown>> = {}) {
  await firestoreFalso
    .collection('users')
    .doc(uid)
    .set({ uid, tier: 'cobre', puntosVigentes: 0, activo: true, ...datos });
}

describe('recalcularVigenciaTodos', () => {
  it('sin socios activos, no hace nada', async () => {
    const r = await recalcularVigenciaTodos();
    expect(r).toEqual({ total: 0, actualizados: 0 });
  });

  it('ignora a los socios inactivos', async () => {
    await crearSocio('socio-inactivo-1', { activo: false, puntosVigentes: 999 });
    await firestoreFalso.collection('transactions').add({ uid: 'socio-inactivo-1', puntos: 1, fecha: fechaISO(1) });

    const r = await recalcularVigenciaTodos();

    expect(r.total).toBe(0);
    const ficha = await firestoreFalso.collection('users').doc('socio-inactivo-1').get();
    expect(ficha.data()?.['puntosVigentes']).toBe(999); // no tocado
  });

  it('actualiza puntosVigentes y tier cuando cambiaron, y no toca al que ya estaba al día', async () => {
    const uid1 = 'socio-recalc-1';
    const uid2 = 'socio-recalc-2';
    await crearSocio(uid1, { puntosVigentes: 0, tier: 'cobre' });
    await firestoreFalso.collection('transactions').add({ uid: uid1, puntos: 60_000, fecha: fechaISO(10) });
    await crearSocio(uid2, { puntosVigentes: 500, tier: 'cobre' }); // sin transacciones: debería seguir en 0, no 500

    const r = await recalcularVigenciaTodos();

    expect(r.total).toBe(2);
    expect(r.actualizados).toBe(2); // ambos cambian: uid1 sube a silver, uid2 baja a 0

    const ficha1 = await firestoreFalso.collection('users').doc(uid1).get();
    expect(ficha1.data()).toMatchObject({ puntosVigentes: 60_000, tier: 'silver' });

    const ficha2 = await firestoreFalso.collection('users').doc(uid2).get();
    expect(ficha2.data()).toMatchObject({ puntosVigentes: 0, tier: 'cobre' });
  });

  it('no escribe nada si ya estaba al día (evita un update innecesario)', async () => {
    const uid = 'socio-al-dia';
    await crearSocio(uid, { puntosVigentes: 0, tier: 'cobre' });

    const r = await recalcularVigenciaTodos();

    expect(r.actualizados).toBe(0);
  });

  // Bug que este test evita reintroducir: procesar en tandas concurrentes (en vez de uno
  // por uno) no tiene que perder ni mezclar el resultado de ningún socio — cada uno es
  // independiente del resto.
  it('procesa correctamente más socios que el tamaño de una tanda, sin perder ninguno', async () => {
    // Este archivo comparte un solo Firestore falso entre tests (igual que puntos.spec.ts):
    // ya puede haber socios activos de tests anteriores, así que el total esperado es
    // relativo a los que ya había, no un número fijo.
    const previos = (await firestoreFalso.collection('users').where('activo', '==', true).get()).size;

    const CANTIDAD = 63; // más de dos tandas completas (TAMANO_TANDA = 25)
    for (let i = 0; i < CANTIDAD; i++) {
      const uid = `socio-tanda-${i}`;
      await crearSocio(uid, { puntosVigentes: 0, tier: 'cobre' });
      await firestoreFalso.collection('transactions').add({ uid, puntos: 1000 * (i + 1), fecha: fechaISO(5) });
    }

    const r = await recalcularVigenciaTodos();

    expect(r.total).toBe(previos + CANTIDAD);
    expect(r.actualizados).toBeGreaterThanOrEqual(CANTIDAD); // los 63 nuevos, como mínimo

    // Spot-check de un par de socios, para confirmar que cada uno recibió SU propio total.
    const socio0 = await firestoreFalso.collection('users').doc('socio-tanda-0').get();
    expect(socio0.data()?.['puntosVigentes']).toBe(1000);
    const socio62 = await firestoreFalso.collection('users').doc('socio-tanda-62').get();
    expect(socio62.data()?.['puntosVigentes']).toBe(63_000);
  });
});
