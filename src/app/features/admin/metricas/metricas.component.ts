import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TIERS, tierDef } from '../../../core/config/club-rules';
import { TierId } from '../../../core/models/user.model';
import { ClubMetrics, MetricsService } from '../../../core/services/metrics.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';

@Component({
  selector: 'app-metricas',
  imports: [DecimalPipe, RouterLink, InlineAlertComponent],
  styleUrl: './metricas.component.scss',
  template: `
    <section class="page">

      <div class="spread encabezado">
        <div>
          <h1>Métricas</h1>
          <p class="lead sin-margen">Cómo viene el club en los últimos 30 días.</p>
        </div>
        <a class="btn ghost sm" routerLink="/admin/historial">Historial de años anteriores →</a>
      </div>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Calculando métricas…</p>
      } @else if (metricas(); as m) {
        <div class="grid cols">
          <article class="card tarjeta">
            <span class="muted">Socios</span>
            <strong>{{ m.sociosTotales | number: '1.0-0' }}</strong>
            <span class="muted pie">{{ m.sociosVerificados }} verificados</span>
          </article>
          <article class="card tarjeta">
            <span class="muted">Altas (30 días)</span>
            <strong>{{ m.altasUltimos30Dias | number: '1.0-0' }}</strong>
          </article>
          <article class="card tarjeta">
            <span class="muted">Facturación (30 días)</span>
            <strong>\${{ m.facturacionUltimos30Dias | number: '1.0-0' }}</strong>
            <span class="muted pie">{{ m.comprasUltimos30Dias }} compras</span>
          </article>
          <article class="card tarjeta">
            <span class="muted">Ticket promedio</span>
            <strong>\${{ m.ticketPromedio | number: '1.0-0' }}</strong>
          </article>
          <article class="card tarjeta">
            <span class="muted">Puntos en circulación</span>
            <strong>{{ m.puntosEnCirculacion | number: '1.0-0' }}</strong>
            <span class="muted pie">saldo canjeable de todos los socios</span>
          </article>
          <article class="card tarjeta">
            <span class="muted">Cupones</span>
            <strong>{{ m.cuponesUsados }} / {{ m.cuponesEmitidos }}</strong>
            <span class="muted pie">usados sobre emitidos</span>
          </article>
        </div>

        <div class="grid columnas segunda">
          <article class="card">
            <h2>Socios por nivel</h2>
            @for (tier of tiers; track tier.id) {
              <div class="fila">
                <span class="badge" [class]="tier.id">{{ tier.nombre }}</span>
                <div class="barra">
                  <span [style.width.%]="porcentajeTier(tier.id)"></span>
                </div>
                <strong>{{ m.sociosPorTier[tier.id] }}</strong>
              </div>
            }
          </article>

          <article class="card">
            <h2>Facturación por mes</h2>
            @if (maximoMensual() === 0) {
              <p class="empty">Todavía no hay compras registradas.</p>
            } @else {
              @for (mes of m.facturacionMensual; track mes.mes) {
                <div class="fila">
                  <span class="mes">{{ mes.mes }}</span>
                  <div class="barra">
                    <span [style.width.%]="porcentajeMes(mes.total)"></span>
                  </div>
                  <strong>\${{ mes.total | number: '1.0-0' }}</strong>
                </div>
              }
            }
          </article>
        </div>
      }

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Resume los últimos 30 días: socios, facturación, cupones y distribución por nivel.</li>
          <li>"Historial de años anteriores" guarda un cierre por año, armado solo cada 1° de enero.</li>
        </ul>
      </div>
    </section>
  `,
})
export class MetricasComponent {
  private readonly metrics = inject(MetricsService);
  readonly tiers = TIERS;
  readonly nombreTier = (tier: TierId) => tierDef(tier).nombre;

  readonly metricas = signal<ClubMetrics | null>(null);
  readonly cargando = signal(true);
  readonly error = signal('');

  readonly maximoMensual = computed(() =>
    Math.max(0, ...(this.metricas()?.facturacionMensual.map((m) => m.total) ?? [0])),
  );

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.metricas.set(await this.metrics.calcular());
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  porcentajeTier(tier: TierId): number {
    const m = this.metricas();
    if (!m || m.sociosTotales === 0) return 0;
    return Math.round((m.sociosPorTier[tier] / m.sociosTotales) * 100);
  }

  porcentajeMes(total: number): number {
    const maximo = this.maximoMensual();
    return maximo === 0 ? 0 : Math.round((total / maximo) * 100);
  }
}
