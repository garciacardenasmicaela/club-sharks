import { Component, OnDestroy, OnInit, afterNextRender, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { gsap } from 'gsap';
import type { IconNode } from 'lucide';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

interface TabPortal {
  path: string;
  exact?: boolean;
  label: string;
  icon: IconNode;
}

/**
 * Shell del portal del socio: header con la sesión y las 7 pestañas rediseñadas, envolviendo
 * el `<router-outlet>` de /socio/*. Trae su propio header/nav (como la landing) — por eso
 * "/socio" está en la lista de rutas con chrome propio de `App`.
 *
 * Animaciones: acá va GSAP solo, sin Lenis ni ScrollTrigger — el portal es de trabajo, no de
 * scroll largo. Una entrada breve al cargar y un fade corto cada vez que cambia de pestaña
 * (vía `(activate)` del router-outlet), respetando `prefers-reduced-motion`.
 */
@Component({
  selector: 'app-portal-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, FooterComponent],
  styleUrl: './portal-shell.component.scss',
  template: `
    <a class="skip-link" href="#member-content">Saltar al contenido</a>

    <header class="member-header">
      <div class="member-shell member-header-inner">
        <a class="member-brand" routerLink="/" aria-label="Club Sharks, volver a la landing">
          <picture>
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
          </picture>
          <span><strong>Club Sharks</strong><small>Mi membresía</small></span>
        </a>

        @if (socio(); as s) {
          <div class="member-account">
            <div class="member-user" [attr.aria-label]="'Sesión de ' + s.nombre + ', nivel ' + nombreTier(s.tier)">
              <span class="member-avatar" aria-hidden="true">{{ s.nombre.charAt(0) }}</span>
              <span><strong>{{ s.nombre }}</strong><small>Socio {{ nombreTier(s.tier) }}</small></span>
            </div>
            <button class="member-logout" type="button" (click)="salir()">
              Salir <app-icon [node]="icons.logOut" [size]="16" />
            </button>
          </div>
        }
      </div>
    </header>

    <nav class="member-nav" aria-label="Secciones de mi cuenta">
      <div class="member-shell member-tabs" role="tablist" aria-label="Portal del socio">
        @for (tab of tabs; track tab.path) {
          <a
            role="tab"
            [routerLink]="tab.path"
            routerLinkActive="is-active-tab"
            [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
            #rla="routerLinkActive"
            [attr.aria-selected]="rla.isActive"
          >
            <app-icon [node]="tab.icon" [size]="17" /><span>{{ tab.label }}</span>
          </a>
        }
      </div>
    </nav>

    <main id="member-content" class="member-main member-shell" tabindex="-1">
      <router-outlet (activate)="alCambiarPanel()" />
    </main>

    <app-footer />
  `,
})
export class PortalShellComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertService);

  protected readonly icons = icons;
  readonly socio = this.auth.appUser;

  readonly tabs: TabPortal[] = [
    { path: '/socio', exact: true, label: 'Dashboard', icon: icons.layoutDashboard },
    { path: '/socio/premios', label: 'Premios', icon: icons.gift },
    { path: '/socio/cupones', label: 'Mis cupones', icon: icons.ticketCheck },
    { path: '/socio/movimientos', label: 'Movimientos', icon: icons.history },
    { path: '/socio/carnet', label: 'Mi carnet', icon: icons.badgeCheck },
    { path: '/socio/perfil', label: 'Mi perfil', icon: icons.userRound },
    { path: '/socio/comercios', label: 'Comercios', icon: icons.store },
    { path: '/socio/soporte', label: 'Soporte', icon: icons.lifeBuoy },
  ];

  private readonly reducido =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private primeraCarga = true;

  constructor() {
    afterNextRender(() => {
      if (this.reducido) return;
      gsap.from('.member-header, .member-nav', {
        opacity: 0,
        y: -12,
        duration: 0.5,
        ease: 'power2.out',
        stagger: 0.08,
      });
      gsap.from('#member-content', { opacity: 0, y: 14, duration: 0.5, delay: 0.1, ease: 'power2.out' });
    });
  }

  ngOnInit(): void {
    document.body.classList.add('tema-portal');
  }

  ngOnDestroy(): void {
    document.body.classList.remove('tema-portal');
  }

  /** Fade corto del contenido cada vez que se activa un panel nuevo (no en la primera carga). */
  alCambiarPanel(): void {
    if (this.primeraCarga) {
      this.primeraCarga = false;
      return;
    }
    if (this.reducido) return;
    gsap.from('#member-content', { opacity: 0, y: 8, duration: 0.35, ease: 'power2.out' });
  }

  nombreTier(tier: string): string {
    return tier.charAt(0).toUpperCase() + tier.slice(1);
  }

  /**
   * Sin try/catch, un fallo de signOut() (ej. sin conexión) dejaba el botón "sin hacer
   * nada": ni cierra sesión, ni avisa, ni navega — el socio se queda ahí sin ningún indicio
   * de qué pasó. mensajeDeError ya sabe traducir 'auth/network-request-failed' y demás.
   */
  async salir(): Promise<void> {
    try {
      await this.auth.salir();
      await this.router.navigate(['/']);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Probá de nuevo en unos segundos.');
    }
  }
}
