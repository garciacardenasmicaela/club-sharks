import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { IconNode } from 'lucide';

/**
 * Ícono de Lucide, renderizado desde su definición vectorial (sin el runtime DOM de
 * `lucide`, que está pensado para reemplazar `<i data-lucide>` a mano, no para Angular).
 */
@Component({
  selector: 'app-icon',
  template: `<span class="icon" [innerHTML]="svg()" aria-hidden="true"></span>`,
  styles: [
    `
      :host {
        display: inline-flex;
      }
      .icon {
        display: contents;
      }
      .icon svg {
        display: block;
        width: 1em;
        height: 1em;
      }
    `,
  ],
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly node = input.required<IconNode>();
  /** En píxeles. Va como atributo directo del `<svg>`: el CSS del componente que lo usa no
   * le llega (este `<svg>` se inyecta con innerHTML, así que nunca tiene el atributo de
   * encapsulación de Angular con el que un selector como ".card svg" podría alcanzarlo). */
  readonly size = input(24);

  readonly svg = computed<SafeHtml>(() => {
    const children = this.node()
      .map(([tag, attrs]) => {
        const attrStr = Object.entries(attrs)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => `${key}="${value}"`)
          .join(' ');
        return `<${tag} ${attrStr}></${tag}>`;
      })
      .join('');
    const size = this.size();
    const raw = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="display:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;
    return this.sanitizer.bypassSecurityTrustHtml(raw);
  });
}
