import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/** Ícono oficial de una red social, desde `simple-icons`. Color por `currentColor` (grises en el footer). */
@Component({
  selector: 'app-brand-icon',
  template: `<span class="brand-icon" [innerHTML]="svg()" aria-hidden="true"></span>`,
  styles: [
    `
      :host {
        display: inline-flex;
      }
      .brand-icon {
        display: contents;
      }
      .brand-icon svg {
        display: block;
        width: 1em;
        height: 1em;
        fill: currentColor;
      }
    `,
  ],
})
export class BrandIconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  /** El `d` del path de simple-icons (viewBox siempre 0 0 24 24). */
  readonly path = input.required<string>();
  /** Ídem IconComponent: como atributo del `<svg>`, no vía CSS del componente que lo usa. */
  readonly size = input(20);

  readonly svg = computed<SafeHtml>(() => {
    const size = this.size();
    const raw = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" style="display:block" viewBox="0 0 24 24"><path d="${this.path()}"/></svg>`;
    return this.sanitizer.bypassSecurityTrustHtml(raw);
  });
}
