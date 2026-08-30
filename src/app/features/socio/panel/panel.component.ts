import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardViewComponent } from '../../../shared/components/dashboard-view/dashboard-view.component';

@Component({
  selector: 'app-panel',
  imports: [RouterLink, DashboardViewComponent],
  styleUrl: './panel.component.scss',
  template: `
    @if (!auth.estaVerificado()) {
      <p class="verificacion-pendiente">
        Tu correo todavía no está verificado.
        <a routerLink="/verificar">Verificalo ahora</a> para poder canjear premios.
      </p>
    }

    @if (socio(); as s) {
      <app-dashboard-view [socio]="s" />
    }
  `,
})
export class PanelComponent {
  readonly auth = inject(AuthService);
  readonly socio = this.auth.appUser;

  constructor() {
    // Los puntos pueden haber cambiado en caja desde el último ingreso.
    this.auth.recargarFicha();
  }
}
