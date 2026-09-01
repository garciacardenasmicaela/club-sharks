import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AccessDialogService } from '../../../features/auth/access-dialog/access-dialog.service';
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
          <button type="button" (click)="accessDialog.abrir('signup')">Crear cuenta</button>
          <button class="login" type="button" (click)="accessDialog.abrir('login')">Iniciar sesión</button>
        }
      </nav>
    </header>
  `,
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
