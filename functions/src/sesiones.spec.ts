import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { registrarSesionCore, cerrarSesionDispositivoCore } = await import('./sesiones.js');

function fechaISO(diasAtras: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - diasAtras);
  return fecha.toISOString();
}

describe('registrarSesionCore', () => {
  it('el primer dispositivo de una cuenta se registra sin problema', async () => {
    const uid = 'socio-1er-dispositivo';
    await registrarSesionCore(uid, 'd1');

    const doc = await firestoreFalso.collection('sessions').doc(`${uid}_d1`).get();
    expect(doc.data()).toMatchObject({ uid, deviceId: 'd1' });
  });

  it('un 2º dispositivo distinto también entra', async () => {
    const uid = 'socio-2-dispositivos';
    await registrarSesionCore(uid, 'd1');
    await registrarSesionCore(uid, 'd2');

    const todas = await firestoreFalso.collection('sessions').where('uid', '==', uid).get();
    expect(todas.size).toBe(2);
  });

  // Bug que este test evita reintroducir: antes de este fix, nada impedía que una cuenta
  // tuviera sesión abierta en cualquier cantidad de dispositivos a la vez, indefinidamente.
  it('un 3er dispositivo nuevo se rechaza mientras los otros 2 sigan activos', async () => {
    const uid = 'socio-3er-dispositivo';
    await registrarSesionCore(uid, 'd1');
    await registrarSesionCore(uid, 'd2');

    await expect(registrarSesionCore(uid, 'd3')).rejects.toThrow('Ya tenés sesión iniciada en 2 dispositivos.');

    const todas = await firestoreFalso.collection('sessions').where('uid', '==', uid).get();
    expect(todas.size).toBe(2); // el intento rechazado no dejó un 3er documento.
  });

  it('reintentar con un dispositivo YA registrado nunca rechaza, aunque ya haya 2 activos', async () => {
    const uid = 'socio-mismo-dispositivo';
    await registrarSesionCore(uid, 'd1');
    await registrarSesionCore(uid, 'd2');

    await expect(registrarSesionCore(uid, 'd1')).resolves.toBeUndefined();

    const todas = await firestoreFalso.collection('sessions').where('uid', '==', uid).get();
    expect(todas.size).toBe(2); // se actualizó el existente, no se creó uno nuevo.
  });

  it('un dispositivo inactivo hace más de 30 días libera su lugar solo', async () => {
    const uid = 'socio-libera-inactivo';
    await firestoreFalso.collection('sessions').doc(`${uid}_viejo`).set({
      uid,
      deviceId: 'viejo',
      creadoEn: fechaISO(40),
      ultimaActividad: fechaISO(31), // más de 30 días sin actividad
    });
    await registrarSesionCore(uid, 'd2');

    // Con "viejo" ya vencido, esto es en la práctica el 2º dispositivo activo: entra bien.
    await expect(registrarSesionCore(uid, 'd3')).resolves.toBeUndefined();
  });
});

describe('cerrarSesionDispositivoCore', () => {
  it('borra la sesión de este dispositivo, liberando el lugar para otro', async () => {
    const uid = 'socio-libera-lugar';
    await registrarSesionCore(uid, 'd1');
    await registrarSesionCore(uid, 'd2');

    await cerrarSesionDispositivoCore(uid, 'd1');

    const todas = await firestoreFalso.collection('sessions').where('uid', '==', uid).get();
    expect(todas.size).toBe(1);
    // El 3er dispositivo ahora entra: "d1" liberó su lugar.
    await expect(registrarSesionCore(uid, 'd3')).resolves.toBeUndefined();
  });
});
