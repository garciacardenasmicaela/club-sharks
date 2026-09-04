import { Injectable } from '@angular/core';
import type Lenis from 'lenis';

/**
 * Puente hacia el scroll suave (Lenis) que arma HomeComponent para la landing.
 *
 * El footer vive en todas las páginas (Angular lo pinta una sola vez, fuera de Home), pero
 * sus links "Explorar" (#como-funciona, #niveles, #beneficios) solo tienen sentido cuando
 * ya se está en "/" — ahí es donde HomeComponent tiene su Lenis montado. Sin este puente,
 * el footer no tenía forma de llegar a esa instancia (es privada del componente) y caía a
 * un scrollIntoView nativo: funcionaba, pero se sentía como un salto brusco al lado del
 * resto de la página, que desliza con Lenis. Registrando la instancia acá, el footer usa
 * exactamente la misma animación que los links del nav.
 */
@Injectable({ providedIn: 'root' })
export class ScrollService {
  private lenis?: Lenis;

  /** HomeComponent llama esto al montar su Lenis, y de nuevo con `undefined` al destruirse. */
  registrar(lenis: Lenis | undefined): void {
    this.lenis = lenis;
  }

  /**
   * Scrollea suave hasta el elemento con ese id. Devuelve false sin hacer nada si el
   * elemento no existe en la página actual (por ejemplo, se llamó desde una ruta que no es
   * la landing) — quien llama decide qué hacer en ese caso (dejar navegar el routerLink).
   *
   * Sin offset por default: `html { scroll-padding-top: var(--sk-header-height) }`
   * (styles.scss) ya deja esos 88px de aire para el header fijo, y Lenis lo lee solo al
   * resolver la posición de destino (ver `scroll-padding-top`/`scrollPaddingTop` en
   * node_modules/lenis/dist/lenis.mjs). Pasarle acá ADEMÁS un `offset: -88` propio los
   * restaba dos veces — 176px en vez de 88 — dejando ese margen de más que se veía como la
   * sección anterior asomando arriba, con el título de la sección empujado más abajo de lo
   * que corresponde. Un `offset` explícito sigue disponible para el caso puntual que lo
   * necesite, pero ya no hace falta para el uso normal (nav y footer).
   */
  scrollToId(id: string, opciones: { offset?: number; duration?: number } = {}): boolean {
    const destino = document.getElementById(id);
    if (!destino) return false;

    if (this.lenis) {
      // duration/easing explícitos acá (y no en el constructor de Lenis): este es un salto
      // puntual disparado por un click, no el scroll continuo del trackpad, así que sí tiene
      // sentido animarlo con una curva fija. Ver el comentario en HomeComponent.configurarAnimaciones
      // sobre por qué el constructor de Lenis ya no lleva estas dos opciones.
      this.lenis.scrollTo(`#${id}`, {
        offset: opciones.offset ?? 0,
        duration: opciones.duration ?? 1.05,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
    } else {
      destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return true;
  }
}
