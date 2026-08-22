import { Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

export interface SubNavLink {
  label: string;
  path: string;
  /** Para el link de índice, que si no queda activo en todas las hijas. */
  exact?: boolean;
}

/** Barra de secciones, compartida por el panel del socio y el de administración. */
@Component({
  selector: 'app-sub-nav',
  imports: [RouterLink, RouterLinkActive],
  styleUrl: './sub-nav.component.scss',
  template: `
    <nav class="sub-nav">
      @for (link of links(); track link.path) {
        <a
          [routerLink]="link.path"
          routerLinkActive="activo"
          [routerLinkActiveOptions]="{ exact: link.exact ?? false }"
          >{{ link.label }}</a
        >
      }
    </nav>
  `,
})
export class SubNavComponent {
  readonly links = input.required<SubNavLink[]>();
}
