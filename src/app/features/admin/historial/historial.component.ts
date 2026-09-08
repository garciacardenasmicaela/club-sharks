import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HistorialAnual } from '../../../core/models/historial.model';
import { HistorialService } from '../../../core/services/historial.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';

const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/**
 * Historial de años anteriores: separado de Métricas a propósito. Métricas muestra el
 * estado actual del club (últimos 30 días, distribución de niveles de hoy); esto es el
 * archivo de años ya cerrados, que se arma solo cada 1° de enero (Cloud Function
 * `cerrarAnio`) para no tener que reescanear todo el histórico cada vez que se abre la
 * pantalla.
 */
@Component({
  selector: 'app-historial',
  imports: [DecimalPipe, FormsModule, RouterLink, InlineAlertComponent],
  styleUrl: './historial.component.scss',
  template: `
    <section class="page">
      <a class="volver" routerLink="/admin/metricas">← Volver a Métricas</a>

      <h1>Historial de años anteriores</h1>
      <p class="lead">
        Se archiva solo cada 1° de enero: el año que termina queda guardado acá, con el
        contador de Métricas arrancando de cero para el que empieza.
      </p>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando historial…</p>
      } @else if (anios().length === 0) {
        <div class="card vacio">
          <p class="empty">Todavía no hay ningún año cerrado.</p>
          <button class="btn ghost" type="button" [disabled]="sembrando()" (click)="sembrarEjemplo()">
            @if (sembrando()) {
              <span class="spinner" aria-hidden="true"></span>
            }
            {{ sembrando() ? 'Cargando…' : 'Cargar 2025 de ejemplo' }}
          </button>
        </div>
      } @else {
        <div class="selector-anio">
          @for (h of anios(); track h.anio) {
            <button
              class="btn sm"
              [class.ghost]="anioElegido() !== h.anio"
              type="button"
              (click)="anioElegido.set(h.anio)"
            >
              {{ h.anio }}
            </button>
          }
        </div>

        @if (elegido(); as h) {
          @if (h.esEjemplo) {
            <app-inline-alert tipo="info">Estos son datos de ejemplo, no un cierre real todavía.</app-inline-alert>
          }

          <div class="grid cols">
            <article class="card tarjeta">
              <span class="muted">Facturación {{ h.anio }}</span>
              <strong>\${{ h.facturacionTotal | number: '1.0-0' }}</strong>
            </article>
            <article class="card tarjeta">
              <span class="muted">Compras</span>
              <strong>{{ h.comprasTotales | number: '1.0-0' }}</strong>
            </article>
            <article class="card tarjeta">
              <span class="muted">Ticket promedio</span>
              <strong>\${{ h.ticketPromedio | number: '1.0-0' }}</strong>
            </article>
            <article class="card tarjeta">
              <span class="muted">Altas en el año</span>
              <strong>{{ h.altasDelAnio | number: '1.0-0' }}</strong>
            </article>
            <article class="card tarjeta">
              <span class="muted">Puntos otorgados</span>
              <strong>{{ h.puntosOtorgados | number: '1.0-0' }}</strong>
            </article>
            <article class="card tarjeta">
              <span class="muted">Cupones (emitidos / usados)</span>
              <strong>{{ h.cuponesEmitidos }} / {{ h.cuponesUsados }}</strong>
            </article>
          </div>

          <article class="card meses">
            <div class="spread">
              <h2>Facturación por mes</h2>
              <div class="field sin-margen filtro-mes">
                <label for="mes">Mes</label>
                <select id="mes" [(ngModel)]="mesElegido">
                  <option [ngValue]="null">Todos</option>
                  @for (mes of h.facturacionPorMes; track mes.mes) {
                    <option [ngValue]="mes.mes">{{ nombreMes(mes.mes) }}</option>
                  }
                </select>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Mes</th>
                    <th class="derecha">Facturación</th>
                  </tr>
                </thead>
                <tbody>
                  @for (mes of mesesFiltrados(h); track mes.mes) {
                    <tr>
                      <td>{{ nombreMes(mes.mes) }}</td>
                      <td class="derecha">\${{ mes.total | number: '1.0-0' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </article>
        }
      }

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Muestra un año ya cerrado: facturación, compras, altas, puntos y cupones.</li>
          <li>Se archiva solo cada 1° de enero, sin que haga falta hacer nada.</li>
        </ul>
      </div>
    </section>
  `,
})
export class HistorialComponent {
  private readonly historial = inject(HistorialService);

  readonly cargando = signal(true);
  readonly sembrando = signal(false);
  readonly error = signal('');
  readonly anios = signal<HistorialAnual[]>([]);
  readonly anioElegido = signal<number | null>(null);
  readonly mesElegido = signal<number | null>(null);

  readonly elegido = computed(() => this.anios().find((h) => h.anio === this.anioElegido()) ?? null);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const anios = await this.historial.listarAnios();
      this.anios.set(anios);
      if (anios.length > 0) this.anioElegido.set(anios[0].anio);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  async sembrarEjemplo(): Promise<void> {
    if (this.sembrando()) return;
    this.sembrando.set(true);
    this.error.set('');

    try {
      const historial = await this.historial.sembrarEjemplo();
      this.anios.set([historial]);
      this.anioElegido.set(historial.anio);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.sembrando.set(false);
    }
  }

  nombreMes(mes: number): string {
    return NOMBRES_MES[mes - 1] ?? String(mes);
  }

  mesesFiltrados(h: HistorialAnual): HistorialAnual['facturacionPorMes'] {
    const mes = this.mesElegido();
    return mes === null ? h.facturacionPorMes : h.facturacionPorMes.filter((m) => m.mes === mes);
  }
}
