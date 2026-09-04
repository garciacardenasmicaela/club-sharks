import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { tierDef } from '../../../core/config/club-rules';
import { Transaction } from '../../../core/models/transaction.model';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { aFechaArgentina } from '../../../core/utils/fecha-argentina';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

/** Trae hasta esta cantidad de movimientos: de sobra para que el filtro por fecha tenga
 *  sentido (antes se traían solo 50, el default de PointsService.historial). */
const MAX_MOVIMIENTOS = 200;

@Component({
  selector: 'app-movimientos',
  imports: [DatePipe, DecimalPipe, FormsModule, IconComponent, InlineAlertComponent],
  styles: [
    `
      .history-filtro {
        align-items: flex-end;
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 1rem;
      }
      .history-filtro .field {
        margin: 0;
      }
      .history-filtro .field label {
        display: block;
        font-size: 0.72rem;
        color: var(--sk-muted, #60717e);
        margin-bottom: 0.3rem;
      }
      .history-filtro input[type='date'] {
        font: inherit;
      }
      .history-filtro .button-ghost {
        padding-block: 0.55rem;
      }
      /* Límite de filas visibles: a partir de ahí, scroll adentro de la tarjeta en vez de
       * empujar el resto de la página hacia abajo. */
      .history-table-wrap {
        max-height: 26rem;
        overflow-y: auto;
      }
      .history-table-wrap thead th {
        position: sticky;
        top: 0;
        background: var(--sk-white, #fff);
      }
    `,
  ],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Historial de actividad</span>
        <h1>Movimientos</h1>
        <p>Compras acreditadas, puntos sumados y canjes, en orden cronológico.</p>
      </div>
    </div>

    @if (error()) {
      <app-inline-alert>{{ error() }}</app-inline-alert>
    }

    <div class="movement-stats">
      <article><span>Puntos vigentes</span><strong>{{ vigentes() | number: '1.0-0' }}</strong><small>Últimos {{ mesesVigencia() }} meses</small></article>
      <article><span>Puntos utilizados</span><strong>{{ utilizados() | number: '1.0-0' }}</strong><small>Canjes realizados</small></article>
      <article><span>Balance disponible</span><strong>{{ disponibles() | number: '1.0-0' }}</strong><small>Para nuevos premios</small></article>
    </div>

    <div class="history-card surface-card">
      <div class="history-toolbar">
        <div><span class="card-kicker">Tu historial</span><h2>Actividad reciente</h2></div>
        <span class="period-chip">
          {{ movimientosFiltrados().length }} de {{ movimientos().length }} movimientos
        </span>
      </div>

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando movimientos…</p>
      } @else if (movimientos().length === 0) {
        <div class="history-empty">
          <span class="empty-icon"><app-icon [node]="icons.history" [size]="27" /></span>
          <div>
            <h3>Todavía no registraste movimientos.</h3>
            <p>Las compras acreditadas y los canjes aparecerán aquí con su fecha y su impacto en tus puntos.</p>
          </div>
        </div>
      } @else {
        <div class="history-filtro">
          <div class="field">
            <label for="filtro-desde">Desde</label>
            <input id="filtro-desde" type="date" [ngModel]="desde()" (ngModelChange)="desde.set($event)" [max]="hasta() || undefined" />
          </div>
          <div class="field">
            <label for="filtro-hasta">Hasta</label>
            <input id="filtro-hasta" type="date" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" [min]="desde() || undefined" />
          </div>
          @if (desde() || hasta()) {
            <button class="button button-ghost" type="button" (click)="limpiarFiltro()">Limpiar filtro</button>
          }
        </div>

        @if (movimientosFiltrados().length === 0) {
          <p class="empty">No hay movimientos en ese rango de fechas.</p>
        } @else {
          <div class="table-wrap history-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Detalle</th>
                  <th>Monto</th>
                  <th class="derecha">Puntos</th>
                </tr>
              </thead>
              <tbody>
                @for (movimiento of movimientosFiltrados(); track movimiento.id) {
                  <tr>
                    <td>{{ movimiento.fecha | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td>{{ movimiento.descripcion }}</td>
                    <td>{{ movimiento.monto ? '$' + (movimiento.monto | number: '1.0-0') : '—' }}</td>
                    <td class="derecha" [class.suma]="movimiento.puntos > 0" [class.resta]="movimiento.puntos < 0">
                      {{ movimiento.puntos > 0 ? '+' : '' }}{{ movimiento.puntos | number: '1.0-0' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </div>
  `,
})
export class MovimientosComponent {
  private readonly auth = inject(AuthService);
  private readonly points = inject(PointsService);
  protected readonly icons = icons;

  readonly movimientos = signal<Transaction[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');

  /** Filtro por fecha (solo día, sin hora): valores 'YYYY-MM-DD' de <input type="date">. */
  readonly desde = signal('');
  readonly hasta = signal('');

  readonly vigentes = computed(() => this.auth.appUser()?.puntosVigentes ?? 0);
  /** Ventana de permanencia del nivel actual: 6 meses en Cobre/Silver, 3 en Gold/Elite. */
  readonly mesesVigencia = computed(() => tierDef(this.auth.appUser()?.tier ?? 'cobre').mesesVigencia);
  readonly disponibles = computed(() => this.auth.appUser()?.puntosDisponibles ?? 0);
  readonly utilizados = computed(() =>
    Math.abs(
      this.movimientos()
        .filter((m) => m.puntos < 0)
        .reduce((total, m) => total + m.puntos, 0),
    ),
  );

  /**
   * Compara por día calendario en horario Argentina, no por instante — un canje a las 23:30
   * ART del 10 tiene que aparecer filtrando por el 10, aunque en UTC ya sea 11. El filtro es
   * inclusive en ambas puntas, como se espera de un rango "desde/hasta".
   */
  readonly movimientosFiltrados = computed(() => {
    const desde = this.desde();
    const hasta = this.hasta();
    if (!desde && !hasta) return this.movimientos();

    return this.movimientos().filter((m) => {
      const dia = this.diaArgentina(m.fecha);
      return (!desde || dia >= desde) && (!hasta || dia <= hasta);
    });
  });

  constructor() {
    this.cargar();
  }

  private diaArgentina(fechaIso: string): string {
    const d = aFechaArgentina(new Date(fechaIso));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  limpiarFiltro(): void {
    this.desde.set('');
    this.hasta.set('');
  }

  private async cargar(): Promise<void> {
    const uid = this.auth.appUser()?.uid;
    if (!uid) {
      this.cargando.set(false);
      return;
    }

    try {
      this.movimientos.set(await this.points.historial(uid, MAX_MOVIMIENTOS));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }
}
