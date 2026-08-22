import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardViewComponent } from '../../../shared/components/dashboard-view/dashboard-view.component';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

@Component({
  selector: 'app-panel',
  imports: [RouterLink, SubNavComponent, DashboardViewComponent],
  template: `
    <section class="page">
      <app-sub-nav [links]="links" />

      @if (!auth.estaVerificado()) {
        <p class="alert info">
          Tu correo todavía no está verificado.
          <a routerLink="/verificar">Verificalo ahora</a> para poder canjear premios.
        </p>
      }

      @if (socio(); as s) {
        <app-dashboard-view [socio]="s" />
      }
    </section>
  `,
})
export class PanelComponent {
  readonly auth = inject(AuthService);

  readonly links = SOCIO_LINKS;
  readonly socio = this.auth.appUser;

  constructor() {
    // Los puntos pueden haber cambiado en caja desde el último ingreso.
    this.auth.recargarFicha();
  }
}
