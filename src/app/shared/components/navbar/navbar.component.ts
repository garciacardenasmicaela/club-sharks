import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink],
  styleUrl: './navbar.component.scss',
  template: `
    <header>
      <a class="brand" routerLink="/" aria-label="Club Sharks, inicio">
        <b>S</b><span><strong>CLUB</strong> SHARKS</span>
      </a>

      <nav aria-label="Navegación principal">
        @if (auth.estaLogueado()) {
          @if (auth.esAdmin()) {
            <a routerLink="/admin">Administración</a>
          }
          <a routerLink="/socio">Dashboard</a>
          <button class="salir" type="button" (click)="salir()">Salir</button>
        } @else {
          <a routerLink="/registro">Crear cuenta</a>
          <a class="login" routerLink="/ingresar">Iniciar sesión</a>
        }
      </nav>
    </header>
  `,
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigate(['/']);
  }
}
