import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
const generatePasswordResetLinkMock = vi.fn().mockResolvedValue('https://link-de-prueba');
vi.mock('./admin.js', () => ({
  db: firestoreFalso,
  auth: { generatePasswordResetLink: generatePasswordResetLinkMock, updateUser: vi.fn() },
}));

const enviarCorreoMock = vi.fn().mockResolvedValue(undefined);
vi.mock('./resend.js', () => ({ RESEND_API_KEY: {}, enviarCorreo: enviarCorreoMock }));

const { plantillaRecuperacion, enviarRecuperacionPassword } = await import('./recuperacion.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, role: 'admin' | 'socio') {
  await firestoreFalso.collection('users').doc(uid).set({ uid, role });
}

describe('plantillaRecuperacion', () => {
  const link = 'https://club-sharks.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc123';

  // Bug real que este test evita reintroducir: el correo de `sendPasswordResetEmail` (el
  // que arma Firebase Auth por default, sin esta plantilla propia) no envuelve el enlace en
  // un `<a href>` de verdad — en varios clientes de correo aparecía como texto plano, sin
  // poder tocarlo. Acá se confirma que el enlace SIEMPRE viaja dentro de un `<a href>` real.
  it('el enlace viaja dentro de un <a href> de verdad, no solo como texto', () => {
    const html = plantillaRecuperacion(link);
    expect(html).toContain(`href="${link}"`);
  });

  it('incluye el enlace en texto plano también, como respaldo si el botón no se ve', () => {
    const html = plantillaRecuperacion(link);
    // Aparece tres veces: el href del botón, el href del enlace de respaldo, y el texto
    // visible de ese mismo enlace de respaldo ("copiá y pegá esto").
    const apariciones = html.split(link).length - 1;
    expect(apariciones).toBe(3);
  });

  it('no rompe con un enlace distinto (no queda nada hardcodeado del ejemplo)', () => {
    const otroLink = 'https://otro-dominio.com/accion?oobCode=xyz';
    const html = plantillaRecuperacion(otroLink);
    expect(html).toContain(otroLink);
    expect(html).not.toContain(link);
  });

  // A pedido: el alta en caja ya no manda un código de verificación aparte — este correo
  // (el único que le llega al socio) tiene que leerse como "bienvenido, arrancá acá", no
  // como "alguien pidió cambiarte la contraseña", que suena a algo raro pasando.
  describe('bienvenida (alta en caja)', () => {
    it('sin bienvenida, mantiene el texto de "olvidé mi contraseña" de siempre', () => {
      const html = plantillaRecuperacion(link);
      expect(html).toContain('Alguien (esperamos que vos) pidió cambiar la contraseña');
      expect(html).not.toContain('Bienvenido a Club Sharks');
    });

    it('con bienvenida, cambia a un texto de bienvenida, sin la aclaración de "si no lo pediste"', () => {
      const html = plantillaRecuperacion(link, true);
      expect(html).toContain('Bienvenido a Club Sharks');
      expect(html).toContain('Te dimos de alta como socio en el local');
      expect(html).not.toContain('Alguien (esperamos que vos) pidió cambiar la contraseña');
      expect(html).not.toContain('Si vos no lo pediste');
    });

    it('en ambos casos, el enlace real es el mismo y viaja en un <a href> de verdad', () => {
      const html = plantillaRecuperacion(link, true);
      expect(html).toContain(`href="${link}"`);
    });

    // A pedido explícito: el enlace de "elegir contraseña" del alta en caja usa
    // generatePasswordResetLink (Firebase), que vence a la hora siempre — un valor fijo de
    // Firebase, no configurable desde acá. El código de 6 dígitos del autorregistro (ver
    // verificacion.ts) ya aclaraba su propio vencimiento en el texto ("Vence en 15
    // minutos"); esto le da la misma claridad al correo de alta en caja, sin tocar el otro.
    it('con bienvenida, aclara que el enlace vence en 1 hora', () => {
      const html = plantillaRecuperacion(link, true);
      expect(html).toContain('vence en 1 hora');
    });

    it('sin bienvenida (olvidé mi contraseña de siempre), no agrega esa aclaración', () => {
      const html = plantillaRecuperacion(link);
      expect(html).not.toContain('vence en 1 hora');
    });
  });

  // A pedido: sin esto, quien elegía una contraseña que no cumplía la regla (misma que
  // exige el registro: al menos 6 caracteres, 1 mayúscula, 1 número) recién se enteraba al
  // toparse con el error de la página de Firebase, sin ninguna pista previa de qué esperaba.
  it('en ambos casos (con y sin bienvenida) aclara cómo tiene que ser la contraseña', () => {
    expect(plantillaRecuperacion(link)).toContain('Al menos 6 caracteres, con 1 mayúscula y 1 número');
    expect(plantillaRecuperacion(link, true)).toContain('Al menos 6 caracteres, con 1 mayúscula y 1 número');
  });
});

describe('enviarRecuperacionPassword', () => {
  it('exige un correo válido', async () => {
    await expect(enviarRecuperacionPassword.run(pedido(undefined, { email: 'no-es-un-correo' }))).rejects.toThrow(
      'Hace falta un correo válido.',
    );
  });

  it('sin sesión de admin, "bienvenida" se ignora: manda el texto normal de siempre', async () => {
    await enviarRecuperacionPassword.run(pedido(undefined, { email: 'socio@test.com', bienvenida: true }));

    const llamada = enviarCorreoMock.mock.calls.at(-1)![0];
    expect(llamada.subject).toBe('Recuperar tu contraseña — Club Sharks');
    expect(llamada.html).not.toContain('Bienvenido a Club Sharks');
  });

  it('un socio (no admin) tampoco puede pedir el texto de bienvenida para otro correo', async () => {
    await crearUsuario('socio-1', 'socio');

    await enviarRecuperacionPassword.run(pedido('socio-1', { email: 'otro@test.com', bienvenida: true }));

    const llamada = enviarCorreoMock.mock.calls.at(-1)![0];
    expect(llamada.subject).toBe('Recuperar tu contraseña — Club Sharks');
  });

  it('con sesión de admin, "bienvenida" sí cambia el correo al texto de bienvenida', async () => {
    await crearUsuario('admin-1', 'admin');

    await enviarRecuperacionPassword.run(pedido('admin-1', { email: 'nuevo-socio@test.com', bienvenida: true }));

    const llamada = enviarCorreoMock.mock.calls.at(-1)![0];
    expect(llamada.subject).toBe('¡Bienvenido a Club Sharks! Elegí tu contraseña');
    expect(llamada.html).toContain('Bienvenido a Club Sharks');
  });
});
