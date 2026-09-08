import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
const updateUserMock = vi.fn().mockResolvedValue(undefined);
vi.mock('./admin.js', () => ({
  db: firestoreFalso,
  auth: { updateUser: updateUserMock, generatePasswordResetLink: vi.fn() },
}));
vi.mock('./resend.js', () => ({ RESEND_API_KEY: {}, enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const { plantillaCodigo, marcarVerificadoAltaEnCaja } = await import('./verificacion.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, role: 'admin' | 'socio') {
  await firestoreFalso.collection('users').doc(uid).set({ uid, role });
}

describe('plantillaCodigo', () => {
  it('muestra el código y el nombre', () => {
    const html = plantillaCodigo('Ana', '123456', false);
    expect(html).toContain('Ana');
    expect(html).toContain('123456');
  });

  it('sin nombre, saluda genérico sin dejar una coma colgando', () => {
    const html = plantillaCodigo('', '123456', false);
    expect(html).toContain('Hola 🦈');
    expect(html).not.toContain('Hola,');
  });

  it('para autorregistro, no menciona la contraseña ni agrega el botón al sitio', () => {
    const html = plantillaCodigo('Ana', '123456', false);
    expect(html).not.toContain('elijas tu contraseña');
    expect(html).not.toContain('clubsharks.com.ar');
  });

  it('para alta en caja, aclara lo de la contraseña y agrega el link al sitio', () => {
    const html = plantillaCodigo('Ana', '123456', true);
    expect(html).toContain('elijas tu contraseña');
    expect(html).toContain('https://clubsharks.com.ar/verificar');
    expect(html).toContain('Iniciar sesión y cargar el código');
  });

  // Bug real reportado: el botón mandaba a la portada pelada en vez de a /verificar — desde
  // ahí no había ninguna pista de qué tocar, y quien no encontraba "Ingresar" corría el
  // riesgo real de tocar "Registrarme" y reintentar TODO el alta que el administrador ya
  // había cargado (mismo DNI/correo, así que fallaba con "ya está registrado").
  it('el botón de alta en caja apunta a /verificar, no a la portada pelada', () => {
    const html = plantillaCodigo('Ana', '123456', true);
    expect(html).not.toContain('href="https://clubsharks.com.ar"');
  });
});

describe('marcarVerificadoAltaEnCaja', () => {
  it('exige sesión iniciada', async () => {
    await expect(marcarVerificadoAltaEnCaja.run(pedido(undefined, { uid: 'x' }))).rejects.toThrow(
      'Necesitás iniciar sesión.',
    );
  });

  it('exige que el llamador sea admin', async () => {
    await crearUsuario('socio-1', 'socio');
    await expect(marcarVerificadoAltaEnCaja.run(pedido('socio-1', { uid: 'otro' }))).rejects.toThrow(
      'Solo un administrador puede hacer esto.',
    );
  });

  it('exige el uid del socio a marcar', async () => {
    await crearUsuario('admin-1', 'admin');
    await expect(marcarVerificadoAltaEnCaja.run(pedido('admin-1', {}))).rejects.toThrow('Falta el uid del socio.');
  });

  it('con un admin y un uid, marca emailVerified:true en Auth', async () => {
    await crearUsuario('admin-2', 'admin');
    updateUserMock.mockClear();

    const resultado = await marcarVerificadoAltaEnCaja.run(pedido('admin-2', { uid: 'socio-nuevo' }));

    expect(resultado).toEqual({ ok: true });
    expect(updateUserMock).toHaveBeenCalledWith('socio-nuevo', { emailVerified: true });
  });
});
