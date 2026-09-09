import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { registrarMovimientoAdmin, registrarMovimientoDeTransaccion } = await import('./historial-admin.js');

async function crearUsuario(uid: string, datos: Record<string, unknown>) {
  await firestoreFalso.collection('users').doc(uid).set({ uid, ...datos });
}

/** Fake mínimo del evento que recibe un trigger `onDocumentCreated`. */
function eventoDe(id: string, datos: Record<string, unknown> | undefined) {
  return { data: datos === undefined ? undefined : { id, data: () => datos } } as never;
}

describe('registrarMovimientoAdmin', () => {
  it('busca el nombre del admin y lo guarda junto con el resto de los datos', async () => {
    await crearUsuario('admin-1', { nombre: 'Daniela', apellido: 'Gómez' });

    await registrarMovimientoAdmin({
      adminUid: 'admin-1',
      tipo: 'eliminarSocio',
      socioUid: 'socio-1',
      socioNombre: 'Juan Pérez',
      detalle: 'Borró la cuenta de Juan Pérez.',
      monto: null,
      puntos: null,
      fecha: '2026-09-01T00:00:00.000Z',
    });

    const snap = await firestoreFalso.collection('historialAdmin').get();
    expect(snap.size).toBe(1);
    expect(snap.docs[0]?.data()?.['adminNombre']).toBe('Daniela Gómez');
  });

  it('si el admin ya no existe, igual registra el movimiento con un nombre de reemplazo', async () => {
    await registrarMovimientoAdmin({
      adminUid: 'admin-borrado',
      tipo: 'eliminarSocio',
      socioUid: 'socio-2',
      socioNombre: 'Ana',
      detalle: 'Borró la cuenta de Ana.',
      monto: null,
      puntos: null,
      fecha: '2026-09-01T00:00:00.000Z',
    });

    const snap = await firestoreFalso.collection('historialAdmin').get();
    const movimiento = snap.docs.find((d) => d.data()?.['socioUid'] === 'socio-2');
    expect(movimiento?.data()?.['adminNombre']).toBe('(cuenta borrada)');
  });

  it('con un id dado, escribe en ese documento puntual (idempotente ante reintentos)', async () => {
    await crearUsuario('admin-2', { nombre: 'Gonzalo', apellido: 'Test' });

    const datos = {
      adminUid: 'admin-2',
      tipo: 'compra' as const,
      socioUid: 'socio-3',
      socioNombre: 'Sofía',
      detalle: 'Compra por $10.000',
      monto: 10_000,
      puntos: 1000,
      fecha: '2026-09-01T00:00:00.000Z',
    };

    await registrarMovimientoAdmin(datos, 'txn-123');
    await registrarMovimientoAdmin(datos, 'txn-123'); // simula un reintento del trigger

    const doc = await firestoreFalso.collection('historialAdmin').doc('txn-123').get();
    expect(doc.exists).toBe(true);
    const todos = await firestoreFalso.collection('historialAdmin').get();
    expect(todos.docs.filter((d) => d.id === 'txn-123').length).toBe(1);
  });
});

describe('registrarMovimientoDeTransaccion', () => {
  it('no hace nada si el evento no trae datos', async () => {
    await registrarMovimientoDeTransaccion.run(eventoDe('x', undefined));
    const doc = await firestoreFalso.collection('historialAdmin').doc('x').get();
    expect(doc.exists).toBe(false);
  });

  it('ignora una transacción sin operador (canje o cumpleaños, generados por el sistema)', async () => {
    await registrarMovimientoDeTransaccion.run(
      eventoDe('txn-1', {
        uid: 'socio-1',
        tipo: 'canje',
        monto: null,
        puntos: -5000,
        descripcion: 'Canje',
        operadorUid: null,
        fecha: '2026-09-01T00:00:00.000Z',
      }),
    );
    const doc = await firestoreFalso.collection('historialAdmin').doc('txn-1').get();
    expect(doc.exists).toBe(false);
  });

  it('ignora una transacción con operador pero de un tipo no auditado', async () => {
    await crearUsuario('admin-3', { nombre: 'A', apellido: 'B' });
    await registrarMovimientoDeTransaccion.run(
      eventoDe('txn-2', {
        uid: 'socio-1',
        tipo: 'cumpleanos',
        monto: null,
        puntos: 1000,
        descripcion: 'Puntos de cumpleaños',
        operadorUid: 'admin-3',
        fecha: '2026-09-01T00:00:00.000Z',
      }),
    );
    const doc = await firestoreFalso.collection('historialAdmin').doc('txn-2').get();
    expect(doc.exists).toBe(false);
  });

  it('registra una compra con operador, con el id de la transacción y el nombre del socio', async () => {
    await crearUsuario('admin-4', { nombre: 'Daniela', apellido: 'Gómez' });
    await crearUsuario('socio-4', { nombre: 'Juan', apellido: 'Pérez' });

    await registrarMovimientoDeTransaccion.run(
      eventoDe('txn-3', {
        uid: 'socio-4',
        tipo: 'compra',
        monto: 15_000,
        puntos: 1500,
        descripcion: 'Compra por $15.000',
        operadorUid: 'admin-4',
        fecha: '2026-09-05T12:00:00.000Z',
      }),
    );

    const doc = await firestoreFalso.collection('historialAdmin').doc('txn-3').get();
    expect(doc.exists).toBe(true);
    expect(doc.data()).toMatchObject({
      adminUid: 'admin-4',
      adminNombre: 'Daniela Gómez',
      tipo: 'compra',
      socioUid: 'socio-4',
      socioNombre: 'Juan Pérez',
      detalle: 'Compra por $15.000',
      monto: 15_000,
      puntos: 1500,
    });
  });

  it('registra un ajuste de puntos como tipo "ajustePuntos"', async () => {
    await crearUsuario('admin-5', { nombre: 'A', apellido: 'B' });
    await crearUsuario('socio-5', { nombre: 'C', apellido: 'D' });

    await registrarMovimientoDeTransaccion.run(
      eventoDe('txn-4', {
        uid: 'socio-5',
        tipo: 'ajuste',
        monto: null,
        puntos: -500,
        descripcion: 'Corrección de un error de carga',
        operadorUid: 'admin-5',
        fecha: '2026-09-05T12:00:00.000Z',
      }),
    );

    const doc = await firestoreFalso.collection('historialAdmin').doc('txn-4').get();
    expect(doc.data()?.['tipo']).toBe('ajustePuntos');
    expect(doc.data()?.['puntos']).toBe(-500);
  });
});
