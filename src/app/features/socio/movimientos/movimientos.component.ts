import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Transaction } from '../../../core/models/transaction.model';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

@Component({
  selector: 'app-movimientos',
  imports: [DatePipe, DecimalPipe, SubNavComponent],
  styleUrl: './movimientos.component.scss',
  template: `
    <section class="page">
      <app-sub-nav [links]="links" />

      <h1>Movimientos</h1>
      <p class="lead">Todo lo que sumaste y canjeaste en el club.</p>

      @if (error()) {
        <p class="alert error">{{ error() }}</p>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando movimientos…</p>
      } @else if (movimientos().length === 0) {
        <p class="empty">Todavía no tenés movimientos.</p>
      } @else {
        <div class="table-wrap card">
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
                  <td>
                    {{ movimiento.monto ? '$' + (movimiento.monto | number: '1.0-0') : '—' }}
                  </td>
                  <td class="derecha" [class.suma]="movimiento.puntos > 0" [class.resta]="movimiento.puntos < 0">
                    {{ movimiento.puntos > 0 ? '+' : '' }}{{ movimiento.puntos | number: '1.0-0' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class MovimientosComponent {
  private readonly auth = inject(AuthService);
  private readonly points = inject(PointsService);

  readonly links = SOCIO_LINKS;
  readonly movimientos = signal<Transaction[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');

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
