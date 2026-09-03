import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PUNTOS_POR_BLOQUE, PESOS_POR_BLOQUE, siguienteTier, tierDef } from '../../../core/config/club-rules';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardViewComponent } from '../../../shared/components/dashboard-view/dashboard-view.component';

@Component({
  selector: 'app-panel',
  imports: [RouterLink, DashboardViewComponent, DecimalPipe],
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

      <div class="ayuda-socio">
        <strong>Cómo funciona el club</strong>
        <ul>
          <li>Cada \${{ pesosPorBloque | number: '1.0-0' }} de compra suma {{ puntosPorBloque | number: '1.0-0' }} puntos y {{ puntosPorBloque | number: '1.0-0' }} créditos.</li>
          <li><em>Puntos</em>: definen tu nivel (ventana de {{ nivelActual().mesesVigencia }} meses). <em>Créditos</em>: es lo que canjeás por premios, y no vencen solos.</li>
          @if (proximoNivel(); as p) {
            <li>Te faltan {{ faltanParaProximo() | number: '1.0-0' }} puntos para llegar a {{ p.nombre }}.</li>
          } @else {
            <li>Ya estás en {{ nivelActual().nombre }}, el nivel más alto del club.</li>
          }
          <li>Tu beneficio vigente: {{ beneficioTexto() }}.</li>
        </ul>
      </div>
    }
  `,
})
export class PanelComponent {
  readonly auth = inject(AuthService);
  readonly socio = this.auth.appUser;

  protected readonly pesosPorBloque = PESOS_POR_BLOQUE;
  protected readonly puntosPorBloque = PUNTOS_POR_BLOQUE;

  protected readonly nivelActual = computed(() => tierDef(this.socio()?.tier ?? 'cobre'));
  protected readonly proximoNivel = computed(() => siguienteTier(this.socio()?.tier ?? 'cobre'));
  protected readonly faltanParaProximo = computed(() => {
    const proximo = this.proximoNivel();
    if (!proximo) return 0;
    return Math.max(0, proximo.puntosRequeridos - (this.socio()?.puntosVigentes ?? 0));
  });
  protected readonly beneficioTexto = computed(() => {
    const nivel = this.nivelActual();
    const tope = nivel.descuentoTopeMonto;
    return tope
      ? `${nivel.descuento}% de descuento en compras de hasta $${tope.toLocaleString('es-AR')}`
      : `${nivel.descuento}% de descuento en todas tus compras`;
  });

  constructor() {
    // Los puntos pueden haber cambiado en caja desde el último ingreso.
    this.auth.recargarFicha();
  }
}
