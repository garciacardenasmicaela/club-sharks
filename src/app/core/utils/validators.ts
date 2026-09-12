import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Proveedores de correo más comunes entre los socios del club. No es una lista de "los
 * únicos dominios válidos" (un correo corporativo, por ejemplo, es perfectamente válido y
 * no tiene por qué estar acá) — es la lista contra la que se compara para detectar un typo
 * en ESTOS proveedores puntuales, los que de verdad usa casi todo el mundo.
 */
const DOMINIOS_CONOCIDOS = [
  'gmail.com',
  'hotmail.com',
  'hotmail.com.ar',
  'outlook.com',
  'outlook.com.ar',
  'outlook.es',
  'yahoo.com',
  'yahoo.com.ar',
  'live.com',
  'live.com.ar',
  'icloud.com',
];

/** Distancia de Levenshtein: cantidad mínima de ediciones (agregar, borrar o cambiar un
 *  carácter) para pasar de un string al otro. Con esto se mide qué tan "parecido" es un
 *  dominio mal escrito a uno de los conocidos. */
function distanciaEdicion(a: string, b: string): number {
  const filas = a.length + 1;
  const columnas = b.length + 1;
  const matriz: number[][] = Array.from({ length: filas }, (_, i) => [
    i,
    ...new Array(columnas - 1).fill(0),
  ]);
  for (let j = 1; j < columnas; j++) matriz[0][j] = j;

  for (let i = 1; i < filas; i++) {
    for (let j = 1; j < columnas; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      matriz[i][j] = Math.min(
        matriz[i - 1][j] + 1, // borrar un carácter de a
        matriz[i][j - 1] + 1, // insertar el carácter que falta
        matriz[i - 1][j - 1] + costo, // cambiar un carácter por otro
      );
    }
  }
  return matriz[filas - 1][columnas - 1];
}

/**
 * Detecta un dominio de correo casi correcto pero mal tipeado ("gmail.comc",
 * "hotmial.com", "gmail.con") para los proveedores más comunes — sin bloquear un correo
 * corporativo o de un proveedor que no está en la lista, que puede ser perfectamente
 * válido aunque no se parezca a ninguno de los conocidos.
 *
 * Caso real que motivó esto: una admin, tipeando el correo que le dictaba un socio por
 * teléfono para volver a darlo de alta después de borrarlo por otro typo, escribió
 * "gmail.comc" en vez de "gmail.com" — a un carácter de diferencia, ninguna validación de
 * formato lo detecta porque "gmail.comc" es un dominio con forma válida.
 *
 * Solo se activa si el dominio escrito está a 1 o 2 ediciones de uno conocido sin ser
 * exacto: a esa distancia es casi seguro un typo, no un dominio real distinto. Devuelve el
 * correo completo sugerido (usuario + dominio corregido) para mostrarlo en el error.
 */
export function dominioDeCorreoValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = (control.value as string | null)?.trim().toLowerCase();
    if (!valor || !valor.includes('@')) return null;

    const [usuario, dominio] = valor.split('@');
    if (!usuario || !dominio || DOMINIOS_CONOCIDOS.includes(dominio)) return null;

    let sugerido = '';
    let mejorDistancia = Infinity;
    for (const conocido of DOMINIOS_CONOCIDOS) {
      const distancia = distanciaEdicion(dominio, conocido);
      if (distancia < mejorDistancia) {
        mejorDistancia = distancia;
        sugerido = conocido;
      }
    }

    if (mejorDistancia > 2) return null; // muy distinto de cualquier conocido: no es un typo de estos, puede ser un dominio real
    return { dominioSospechoso: `${usuario}@${sugerido}` };
  };
}

/** Solo dígitos, espacios, guiones, paréntesis y un "+" opcional adelante — una letra ya
 *  alcanza para rechazarlo acá, antes de intentar interpretar el resto. */
const FORMATO_TELEFONO = /^\+?[\d\s()-]+$/;

/**
 * Valida que el teléfono tenga forma de número argentino: código de área + número, con o
 * sin el "54" de país y el "9" de celular que se agregan al escribirlo en formato
 * internacional, y sin pasarse de largo — un número de más de 10 dígitos reales (después
 * de sacar país y el 9) ya es un error de tipeo, no un teléfono real.
 *
 * Acepta un rango (8 a 10 dígitos) en vez de un largo fijo porque el club tiene socios con
 * líneas fijas y celulares, con códigos de área de distinto largo (2 a 4 dígitos) — exigir
 * un total exacto rechazaría números reales.
 */
export function telefonoArgentinoValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = (control.value as string | null)?.trim();
    if (!valor) return null; // el campo vacío lo rechaza Validators.required, no este

    if (!FORMATO_TELEFONO.test(valor)) return { telefonoInvalido: true };

    let digitos = valor.replace(/\D/g, '');
    if (digitos.startsWith('54')) digitos = digitos.slice(2);
    if (digitos.startsWith('0')) digitos = digitos.slice(1);
    if (digitos.startsWith('9') && digitos.length > 10) digitos = digitos.slice(1);

    return /^\d{8,10}$/.test(digitos) ? null : { telefonoInvalido: true };
  };
}
