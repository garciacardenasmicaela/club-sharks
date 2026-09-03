import { describe, expect, it } from 'vitest';
import { plantillaCodigo } from './verificacion.js';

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
    expect(html).toContain('https://clubsharks.com.ar');
    expect(html).toContain('Ir a Club Sharks');
  });
});
