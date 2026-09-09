import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const { alternarRolAdmin } = await import('./admins.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, datos: Record<string, unknown>) {
  await firestoreFalso.collection('users').doc(uid).set({ uid, ...datos });
}

describe('alternarRolAdmin', () => {
  it('exige sesión iniciada', async () => {
    await expect(alternarRolAdmin.run(pedido(undefined, { uid: 'x', esAdmin: true }))).rejects.toThrow(
      'Necesitás iniciar sesión.',
    );
  });

  it('exige que el llamador sea el admin de admins, no alcanza con ser admin común', async () => {
    await crearUsuario('admin-1', { role: 'admin', superAdmin: false });
    await expect(
      alternarRolAdmin.run(pedido('admin-1', { uid: 'socio-1', esAdmin: true })),
    ).rejects.toThrow('Solo el admin de admins puede hacer esto.');
  });

  it('exige uid y esAdmin (booleano)', async () => {
    await crearUsuario('super-1', { role: 'admin', superAdmin: true });
    await expect(alternarRolAdmin.run(pedido('super-1', { uid: 'socio-1' }))).rejects.toThrow(
      'Faltan datos del socio.',
    );
  });

  it('no permite cambiar el propio rol', async () => {
    await crearUsuario('super-2', { role: 'admin', superAdmin: true });
    await expect(
      alternarRolAdmin.run(pedido('super-2', { uid: 'super-2', esAdmin: false })),
    ).rejects.toThrow('No podés cambiar tu propio rol desde acá.');
  });

  it('rechaza si el socio no existe', async () => {
    await crearUsuario('super-3', { role: 'admin', superAdmin: true });
    await expect(
      alternarRolAdmin.run(pedido('super-3', { uid: 'no-existe', esAdmin: true })),
    ).rejects.toThrow('No se encontró la ficha del socio.');
  });

  it('no deja tocar el rol de otro admin de admins', async () => {
    await crearUsuario('super-4', { role: 'admin', superAdmin: true });
    await crearUsuario('super-5', { role: 'admin', superAdmin: true });
    await expect(
      alternarRolAdmin.run(pedido('super-4', { uid: 'super-5', esAdmin: false })),
    ).rejects.toThrow('No se puede tocar el rol de otro admin de admins desde acá.');
  });

  it('asigna el rol de admin a un socio', async () => {
    await crearUsuario('super-6', { role: 'admin', superAdmin: true });
    await crearUsuario('socio-6', { role: 'socio' });

    const resultado = await alternarRolAdmin.run(pedido('super-6', { uid: 'socio-6', esAdmin: true }));

    expect(resultado).toEqual({ ok: true });
    const ficha = await firestoreFalso.collection('users').doc('socio-6').get();
    expect(ficha.data()?.['role']).toBe('admin');
  });

  it('desasigna el rol de admin, vuelve a socio', async () => {
    await crearUsuario('super-7', { role: 'admin', superAdmin: true });
    await crearUsuario('admin-7', { role: 'admin' });

    await alternarRolAdmin.run(pedido('super-7', { uid: 'admin-7', esAdmin: false }));

    const ficha = await firestoreFalso.collection('users').doc('admin-7').get();
    expect(ficha.data()?.['role']).toBe('socio');
  });
});
