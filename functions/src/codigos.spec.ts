import { describe, expect, it } from 'vitest';
import { generarCodigoCupon } from './codigos.js';

describe('generarCodigoCupon', () => {
  it('arranca siempre con el prefijo SHARK-', () => {
    expect(generarCodigoCupon()).toMatch(/^SHARK-/);
  });

  it('tiene 4 caracteres después del prefijo', () => {
    const codigo = generarCodigoCupon();
    expect(codigo.slice('SHARK-'.length)).toHaveLength(4);
  });

  it('nunca usa 0, O, 1 ni I — se confunden al dictarlos en caja', () => {
    // Generamos bastantes para que sea muy improbable que el alfabeto correcto pase por
    // casualidad sin tocar ninguno de los caracteres prohibidos.
    for (let i = 0; i < 200; i++) {
      const cuerpo = generarCodigoCupon().slice('SHARK-'.length);
      expect(cuerpo).not.toMatch(/[01OI]/);
    }
  });

  it('no repite siempre el mismo código', () => {
    const codigos = new Set(Array.from({ length: 50 }, () => generarCodigoCupon()));
    expect(codigos.size).toBeGreaterThan(1);
  });
});
