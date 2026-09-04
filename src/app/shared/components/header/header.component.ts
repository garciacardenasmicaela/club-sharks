import { Component, HostListener, OnDestroy, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessDialogService } from '../../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../../../core/services/auth.service';
import { ScrollService } from '../../../core/services/scroll.service';

/**
 * Header institucional, único para toda la app fuera de admin/socio (que traen su propio
 * shell con su propio nav). Nació en la landing (home.component.ts) y se usa acá tal cual
 * — mismo logo, mismos links, mismo comportamiento — para que /soporte, /terminos,
 * /privacidad y /verificar no tengan cada uno su propia versión recortada del nav (antes
 * vivía un NavbarComponent aparte, con otro diseño y su propio bug de "Salir" sin
 * try/catch que hubo que corregir por separado). Hermano de FooterComponent, mismo motivo
 * y mismo patrón: la landing lo monta directo en su propio template (`app.ts` la marca con
 * "chrome propio"); el resto de las páginas lo reciben a través de `app.html`.
 */
@Component({
  selector: 'app-header',
  imports: [RouterLink],
  styleUrl: './header.component.scss',
  template: `
    <header class="site-header" [class.is-scrolled]="scrolleado()">
      <div class="container header-inner">
        <a class="brand" routerLink="/" aria-label="Club Sharks, ir al inicio">
          <picture>
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
          </picture>
        </a>

        <nav class="desktop-nav" aria-label="Navegación principal">
          <a routerLink="/" fragment="como-funciona" (click)="irASeccion('como-funciona', $event)">Cómo funciona</a>
          <a routerLink="/" fragment="niveles" (click)="irASeccion('niveles', $event)">Niveles</a>
          <a routerLink="/" fragment="beneficios" (click)="irASeccion('beneficios', $event)">Beneficios</a>
          <a routerLink="/" fragment="comunidad" (click)="irASeccion('comunidad', $event)">Comunidad</a>
          <a href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer">Tienda ↗</a>
        </nav>

        <div class="header-actions">
          @if (auth.estaLogueado()) {
            <a class="button button-small button-primary" [routerLink]="panelDe()">
              <span>Mi panel</span><span aria-hidden="true">↗</span>
            </a>
          } @else {
            <button class="text-action" type="button" (click)="abrirAcceso('login')">Ingresar</button>
            <button class="button button-small button-primary" type="button" (click)="abrirAcceso('signup')">
              Ser parte <span aria-hidden="true">↗</span>
            </button>
          }
          <button
            class="menu-button"
            type="button"
            aria-label="Abrir menú"
            aria-controls="mobile-menu"
            [attr.aria-expanded]="menuAbierto()"
            (click)="menuAbierto.set(!menuAbierto())"
          >
            <span></span><span></span>
          </button>
        </div>
      </div>
    </header>

    <div class="mobile-menu" id="mobile-menu" [attr.aria-hidden]="!menuAbierto()" [class.is-open]="menuAbierto()">
      <nav aria-label="Navegación móvil">
        <a routerLink="/" fragment="como-funciona" (click)="menuAbierto.set(false); irASeccion('como-funciona', $event)"
          ><span>01</span>Cómo funciona</a
        >
        <a routerLink="/" fragment="niveles" (click)="menuAbierto.set(false); irASeccion('niveles', $event)"
          ><span>02</span>Niveles</a
        >
        <a routerLink="/" fragment="beneficios" (click)="menuAbierto.set(false); irASeccion('beneficios', $event)"
          ><span>03</span>Beneficios</a
        >
        <a routerLink="/" fragment="comunidad" (click)="menuAbierto.set(false); irASeccion('comunidad', $event)"
          ><span>04</span>Comunidad</a
        >
        <a href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer"><span>05</span>Tienda online ↗</a>
      </nav>
      @if (auth.estaLogueado()) {
        <a class="button button-primary" [routerLink]="panelDe()">Ir a mi panel</a>
      } @else {
        <button class="button button-primary" type="button" (click)="abrirAcceso('login')">Ingresar a Club Sharks</button>
      }
      <p>Sumá puntos. Subí de nivel. Sentite parte.</p>
    </div>
  `,
})
export class HeaderComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  private readonly accessDialogService = inject(AccessDialogService);
  private readonly scrollService = inject(ScrollService);

  readonly scrolleado = signal(false);
  readonly menuAbierto = signal(false);

  constructor() {
    // El bloqueo de scroll del menú móvil vive en el <body> real, no en este componente.
    effect(() => document.body.classList.toggle('menu-open', this.menuAbierto()));
  }

  ngOnDestroy(): void {
    document.body.classList.remove('menu-open');
  }

  panelDe(): string {
    return this.auth.esAdmin() ? '/admin' : '/socio';
  }

  abrirAcceso(tab: 'login' | 'signup'): void {
    this.accessDialogService.abrir(tab);
  }

  /**
   * Mismo patrón que FooterComponent.irASeccion: si ya estamos en "/" y la sección existe
   * en el DOM, scrollea suave con el mismo Lenis que la landing (ScrollService) y cancela
   * la navegación del routerLink; si no (estamos en /soporte, /terminos, etc.), se deja que
   * el routerLink navegue a "/" y el anchorScrolling del router (app.config.ts) hace el
   * resto al llegar.
   */
  irASeccion(id: string, evento: Event): void {
    if (this.scrollService.scrollToId(id)) {
      evento.preventDefault();
    }
  }

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolleado.set(window.scrollY > 8);
  }
}
