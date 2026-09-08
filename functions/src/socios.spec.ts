import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
const updateUserMock = vi.fn().mockResolvedValue(undefined);
vi.mock('./admin.js', () => ({
  db: firestoreFalso,
  auth: { updateUser: updateUserMock, deleteUser: vi.fn() },
}));

const { alternarActivoSocio } = await import('./socios.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, datos: Record<string, unknown>) {
  await firestoreFalso.collection('users').doc(uid).set({ uid, ...datos });
}

describe('alternarActivoSocio', () => {
  it('exige sesión iniciada', async () => {
    await expect(alternarActivoSocio.run(pedido(undefined, { uid: 'x', activo: false }))).rejects.toThrow(
      'Necesitás iniciar sesión.',
    );
  });

  it('exige que el llamador sea admin', async () => {
    await crearUsuario('socio-1', { role: 'socio' });
    await expect(
      alternarActivoSocio.run(pedido('socio-1', { uid: 'otro', activo: false })),
    ).rejects.toThrow('Solo un administrador puede hacer esto.');
  });

  it('un admin no puede desactivar su propia cuenta desde acá', async () => {
    await crearUsuario('admin-1', { role: 'admin' });
    await expect(
      alternarActivoSocio.run(pedido('admin-1', { uid: 'admin-1', activo: false })),
    ).rejects.toThrow('No podés desactivar tu propia cuenta desde acá.');
  });

  it('exige uid y activo (booleano)', async () => {
    await crearUsuario('admin-2', { role: 'admin' });
    await expect(alternarActivoSocio.run(pedido('admin-2', { uid: 'socio-2' }))).rejects.toThrow(
      'Faltan datos del socio.',
    );
  });

  it('rechaza si el socio no existe', async () => {
    await crearUsuario('admin-3', { role: 'admin' });
    await expect(
      alternarActivoSocio.run(pedido('admin-3', { uid: 'no-existe', activo: false })),
    ).rejects.toThrow('No se encontró la ficha del socio.');
  });

  // Bug real que corrige esta función: antes "Desactivar" solo marcaba la ficha — la
  // cuenta de Auth seguía intacta y el socio podía seguir iniciando sesión igual.
  it('al desactivar, deshabilita la cuenta en Auth (disabled:true) Y marca la ficha', async () => {
    await crearUsuario('admin-4', { role: 'admin' });
    await crearUsuario('socio-4', { role: 'socio', activo: true });
    updateUserMock.mockClear();

    const resultado = await alternarActivoSocio.run(pedido('admin-4', { uid: 'socio-4', activo: false }));

    expect(resultado).toEqual({ ok: true });
    expect(updateUserMock).toHaveBeenCalledWith('socio-4', { disabled: true });
    const ficha = await firestoreFalso.collection('users').doc('socio-4').get();
    expect(ficha.data()?.['activo']).toBe(false);
  });

  it('al reactivar, vuelve a habilitar la cuenta en Auth (disabled:false) Y marca la ficha', async () => {
    await crearUsuario('admin-5', { role: 'admin' });
    await crearUsuario('socio-5', { role: 'socio', activo: false });
    updateUserMock.mockClear();

    await alternarActivoSocio.run(pedido('admin-5', { uid: 'socio-5', activo: true }));

    expect(updateUserMock).toHaveBeenCalledWith('socio-5', { disabled: false });
    const ficha = await firestoreFalso.collection('users').doc('socio-5').get();
    expect(ficha.data()?.['activo']).toBe(true);
  });

  it('si la cuenta ya no existe en Auth, igual marca la ficha (no tira error)', async () => {
    await crearUsuario('admin-6', { role: 'admin' });
    await crearUsuario('socio-6', { role: 'socio', activo: true });
    updateUserMock.mockRejectedValueOnce({ code: 'auth/user-not-found' });

    const resultado = await alternarActivoSocio.run(pedido('admin-6', { uid: 'socio-6', activo: false }));

    expect(resultado).toEqual({ ok: true });
    const ficha = await firestoreFalso.collection('users').doc('socio-6').get();
    expect(ficha.data()?.['activo']).toBe(false);
  });
});
