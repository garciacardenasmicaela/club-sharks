import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AccessDialogService } from '../../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../../../core/services/auth.service';

/**
 * Navbar genérico, para las pantallas que no traen su propia cabecera (/soporte,
 * /verificar) — home, el portal del socio y admin ya tienen la suya. Usa el logo real y las
 * clases .member-header/.brand/.member-logout, globales en styles.scss, en vez de una
 * versión propia: así queda igual de "oficial" que el resto de la app, no una variante
 * aparte.
 */
@Component({
  selector: 'app-navbar',
  imports: [RouterLink],
  template: `
    <header class="member-header">
      <div class="member-shell member-header-inner">
        <a class="brand" routerLink="/" aria-label="Club Sharks, ir al inicio">
          <picture>
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
          </picture>
        </a>

        <nav aria-label="Navegación principal">
          @if (auth.estaLogueado()) {
            @if (auth.esAdmin()) {
              <a class="nav-link" routerLink="/admin">Administración</a>
            }
            <a class="nav-link" routerLink="/socio">Dashboard</a>
            <button class="member-logout" type="button" (click)="salir()">Salir</button>
          } @else {
            <button class="nav-link" type="button" (click)="accessDialog.abrir('signup')">Crear cuenta</button>
            <button class="button button-small button-primary" type="button" (click)="accessDialog.abrir('login')">
              Iniciar sesión
            </button>
          }
        </nav>
      </div>
    </header>
  `,
  styles: [
    `
      nav {
        align-items: center;
        display: flex;
        gap: 20px;
      }
      .nav-link {
        background: none;
        border: 0;
        color: var(--sk-silver-light);
        cursor: pointer;
        font-size: 0.78rem;
        font-weight: 700;
        transition: color var(--sk-duration-fast);
      }
      .nav-link:hover {
        color: var(--sk-white);
      }
    `,
  ],
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  readonly accessDialog = inject(AccessDialogService);
  private readonly router = inject(Router);

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigate(['/']);
  }
}
