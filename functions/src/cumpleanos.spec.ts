import { describe, expect, it } from 'vitest';
import { esCumpleanosHoy } from './cumpleanos.js';

describe('esCumpleanosHoy', () => {
  it('true cuando el mes-día coincide', () => {
    expect(esCumpleanosHoy('1990-06-15', '06-15', 2026)).toBe(true);
  });

  it('false para cualquier otro día', () => {
    expect(esCumpleanosHoy('1990-06-15', '06-16', 2026)).toBe(false);
    expect(esCumpleanosHoy('1990-06-15', '07-15', 2026)).toBe(false);
  });

  it('false si no hay fecha de nacimiento cargada', () => {
    expect(esCumpleanosHoy(undefined, '06-15', 2026)).toBe(false);
  });

  // Bug real: sin este caso especial, alguien nacido el 29 de febrero solo "cumple años"
  // en el calendario los años bisiestos (1 de cada 4) — nunca recibía sus puntos ni su
  // cupón de regalo el resto de los años, porque esa fecha simplemente no existe.
  it('un nacido el 29 de febrero festeja el 28 en un año NO bisiesto', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2026)).toBe(true); // 2026 no es bisiesto
  });

  it('un nacido el 29 de febrero festeja el 29 en un año SÍ bisiesto (no el 28)', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-29', 2024)).toBe(true); // 2024 es bisiesto
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2024)).toBe(false);
  });

  it('no confunde a alguien que nació el 28 de febrero con alguien que nació el 29', () => {
    expect(esCumpleanosHoy('2000-02-28', '02-28', 2026)).toBe(true);
    expect(esCumpleanosHoy('2000-02-28', '02-29', 2024)).toBe(false);
  });

  it('el 28 de febrero en un año bisiesto no dispara el caso especial (ese año el 29 sí existe)', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2024)).toBe(false);
  });
});
