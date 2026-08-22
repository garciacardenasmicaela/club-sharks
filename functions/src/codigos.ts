import { randomInt } from 'node:crypto';

/** Sin vocales ni caracteres que se confundan al dictarlos en caja (0/O, 1/I). */
const ALFABETO_CODIGO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const LARGO_CODIGO = 4;

export function generarCodigoCupon(): string {
  let cuerpo = '';
  for (let i = 0; i < LARGO_CODIGO; i++) {
    cuerpo += ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)];
  }
  return `SHARK-${cuerpo}`;
}
