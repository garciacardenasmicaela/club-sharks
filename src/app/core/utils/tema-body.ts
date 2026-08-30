import { DestroyRef, inject } from '@angular/core';

/**
 * Agrega una clase al <body> real mientras el componente que la llama esté vivo, y la saca
 * al destruirse. Hace falta porque un componente Angular con encapsulación emulada nunca
 * llega a tocar el <html>/<body> real — así es como landing, portal, admin y las pantallas
 * públicas de cuenta activan su tema (ver el comentario grande en styles.scss).
 */
export function aplicarTemaBody(clase: string): void {
  document.body.classList.add(clase);
  inject(DestroyRef).onDestroy(() => document.body.classList.remove(clase));
}
