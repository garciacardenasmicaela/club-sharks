import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { tierDef } from '../../../core/config/club-rules';
import { Transaction } from '../../../core/models/transaction.model';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

@Component({
  selector: 'app-movimientos',
  imports: [DatePipe, DecimalPipe, IconComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Historial de actividad</span>
        <h1>Movimientos</h1>
        <p>Compras acreditadas, puntos sumados y canjes, en orden cronológico.</p>
      </div>
    </div>

    @if (error()) {
      <p class="alert error" role="alert">{{ error() }}</p>
    }

    <div class="movement-stats">
      <article><span>Puntos vigentes</span><strong>{{ vigentes() | number: '1.0-0' }}</strong><small>Últimos {{ mesesVigencia() }} meses</small></article>
      <article><span>Puntos utilizados</span><strong>{{ utilizados() | number: '1.0-0' }}</strong><small>Canjes realizados</small></article>
      <article><span>Balance disponible</span><strong>{{ disponibles() | number: '1.0-0' }}</strong><small>Para nuevos premios</small></article>
    </div>

    <div class="history-card surface-card">
      <div class="history-toolbar">
        <div><span class="card-kicker">Tu historial</span><h2>Actividad reciente</h2></div>
        <span class="period-chip">Últimos {{ movimientos().length }} movimientos</span>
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
        <div class="table-wrap">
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
              @for (movimiento of movimientos(); track movimiento.id) {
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

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    const uid = this.auth.appUser()?.uid;
    if (!uid) {
      this.cargando.set(false);
      return;
    }

    try {
      this.movimientos.set(await this.points.historial(uid));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }
}
