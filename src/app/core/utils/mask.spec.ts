import { enmascararDni, enmascararEmail } from './mask';

describe('enmascararDni', () => {
  it('deja solo los últimos 4 dígitos visibles', () => {
    expect(enmascararDni('30123456')).toBe('•••• 3456');
  });

  it('recorta espacios antes de enmascarar', () => {
    expect(enmascararDni('  30123456  ')).toBe('•••• 3456');
  });

  it('no enmascara un DNI de 4 dígitos o menos (no queda nada que ocultar)', () => {
    expect(enmascararDni('1234')).toBe('1234');
    expect(enmascararDni('12')).toBe('12');
    expect(enmascararDni('')).toBe('');
  });

  it('funciona igual con un DNI de 7 dígitos (el mínimo válido del formulario)', () => {
    expect(enmascararDni('3011122')).toBe('•••• 1122');
  });
});

describe('enmascararEmail', () => {
  it('deja la primera letra del usuario y el dominio completo', () => {
    expect(enmascararEmail('ana@club.com')).toBe('a•••@club.com');
  });

  it('nunca usa menos de 3 puntos, aunque el usuario sea muy corto', () => {
    expect(enmascararEmail('an@club.com')).toBe('a•••@club.com');
    expect(enmascararEmail('a@club.com')).toBe('a•••@club.com');
  });

  it('nunca usa más de 6 puntos, aunque el usuario sea muy largo', () => {
    expect(enmascararEmail('unusuariomuylargo@club.com')).toBe('u••••••@club.com');
  });

  it('devuelve el valor original si no hay arroba o falta una de las dos partes', () => {
    expect(enmascararEmail('sin-arroba')).toBe('sin-arroba');
    expect(enmascararEmail('@club.com')).toBe('@club.com');
    expect(enmascararEmail('ana@')).toBe('ana@');
  });
});
