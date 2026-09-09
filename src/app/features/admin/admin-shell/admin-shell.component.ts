import { Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { IconNode } from 'lucide';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

interface TabAdmin {
  path: string;
  label: string;
  icon: IconNode;
}

/**
 * Shell del panel de administración, con el mismo lenguaje visual que la landing y el
 * portal del socio (todavía sin un diseño real del handoff para esta parte — aplicado por
 * extrapolación, a pedido explícito de Micaela, mientras llega el de Figma).
 */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  styleUrl: './admin-shell.component.scss',
  template: `
    <a class="skip-link" href="#admin-content">Saltar al contenido</a>

    <header class="member-header">
      <div class="member-shell member-header-inner">
        <a class="member-brand" routerLink="/admin/operaciones" aria-label="Club Sharks, administración">
          <picture>
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
          </picture>
          <span><strong>Club Sharks</strong><small>Administración</small></span>
        </a>

        @if (usuario(); as u) {
          <div class="member-account">
            <div class="member-user" [attr.aria-label]="'Sesión de ' + u.nombre + ', administrador'">
              <span class="member-avatar" aria-hidden="true">{{ u.nombre.charAt(0) }}</span>
              <span><strong>{{ u.nombre }}</strong><small>Administrador</small></span>
            </div>
            <button class="member-logout" type="button" (click)="salir()">
              Salir <app-icon [node]="icons.logOut" [size]="16" />
            </button>
          </div>
        }
      </div>
    </header>

    <nav class="member-nav" aria-label="Secciones de administración">
      <div class="member-shell member-tabs" role="tablist" aria-label="Panel de administración">
        @for (tab of tabs(); track tab.path) {
          <a
            role="tab"
            [routerLink]="tab.path"
            routerLinkActive="is-active-tab"
            #rla="routerLinkActive"
            [attr.aria-selected]="rla.isActive"
          >
            <app-icon [node]="tab.icon" [size]="17" /><span>{{ tab.label }}</span>
          </a>
        }
      </div>
    </nav>

    <main id="admin-content" class="member-main member-shell" tabindex="-1">
      <router-outlet />
    </main>
  `,
})
export class AdminShellComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertService);

  protected readonly icons = icons;
  readonly usuario = this.auth.appUser;

  /**
   * El tab "Admin" (historial de auditoría de cada admin) solo existe para el admin de
   * admins — un admin común ni lo ve en el menú ni lo puede tipear en la URL (superAdminGuard
   * lo manda de vuelta a Operaciones igual).
   */
  readonly tabs = computed<TabAdmin[]>(() => {
    const tabs: TabAdmin[] = [
      { path: '/admin/operaciones', label: 'Operaciones', icon: icons.creditCard },
      { path: '/admin/socios', label: 'Socios', icon: icons.users },
      { path: '/admin/premios', label: 'Premios', icon: icons.gift },
      { path: '/admin/comercios', label: 'Comercios', icon: icons.store },
      { path: '/admin/comunicacion', label: 'Comunicación', icon: icons.megaphone },
      { path: '/admin/dashboard', label: 'Dashboard', icon: icons.layoutDashboard },
      { path: '/admin/metricas', label: 'Métricas', icon: icons.trendingUp },
    ];
    if (this.usuario()?.superAdmin) {
      tabs.push({ path: '/admin/admins', label: 'Admin', icon: icons.shieldCheck });
    }
    tabs.push({ path: '/admin/soporte', label: 'Soporte', icon: icons.lifeBuoy });
    return tabs;
  });

  ngOnInit(): void {
    document.body.classList.add('tema-admin');
  }

  ngOnDestroy(): void {
    document.body.classList.remove('tema-admin');
  }

  /**
   * Sin try/catch, un fallo de signOut() (ej. sin conexión) dejaba el botón "sin hacer
   * nada": ni cierra sesión, ni avisa, ni navega — el admin se queda ahí sin ningún indicio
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
