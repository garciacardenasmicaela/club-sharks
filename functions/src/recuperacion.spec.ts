import { describe, expect, it } from 'vitest';
import { plantillaRecuperacion } from './recuperacion.js';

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
});
