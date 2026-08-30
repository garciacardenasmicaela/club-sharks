import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Coupon } from '../../../core/models/coupon.model';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

@Component({
  selector: 'app-cupones',
  imports: [DatePipe, SubNavComponent],
  styleUrl: './cupones.component.scss',
  template: `
    <section class="page">
      <app-sub-nav [links]="links" />

      <h1>Mis cupones</h1>
      <p class="lead">Mostrá el código desde el celular al momento de pagar.</p>

      @if (error()) {
        <p class="alert error">{{ error() }}</p>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando cupones…</p>
      } @else if (cupones().length === 0) {
        <p class="empty">Todavía no canjeaste ningún premio.</p>
      } @else {
        @if (disponibles().length > 0) {
          <h2>Para usar</h2>
          <div class="grid cols">
            @for (cupon of disponibles(); track cupon.codigo) {
              <article class="card cupon">
                <span class="badge ok">Disponible</span>
                <strong class="codigo mono">{{ cupon.codigo }}</strong>
                <span>{{ descripcion(cupon) }}</span>
                <span class="muted vence">
                  Vence el {{ cupon.vencimiento | date: 'dd/MM/yyyy' }}
                </span>
              </article>
            }
          </div>
        }

        @if (historicos().length > 0) {
          <h2 class="titulo-historial">Historial</h2>
          <div class="table-wrap card">
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Detalle</th>
                  <th>Estado</th>
                  <th>Fecha</th>
                </tr>
              </thead>
              <tbody>
                @for (cupon of historicos(); track cupon.codigo) {
                  <tr>
                    <td class="mono">{{ cupon.codigo }}</td>
                    <td>{{ descripcion(cupon) }}</td>
                    <td>
                      <span class="badge" [class.ok]="cupon.estado === 'usado'" [class.warn]="cupon.estado === 'vencido'">
                        {{ cupon.estado }}
                      </span>
                    </td>
                    <td>{{ (cupon.usadoEn ?? cupon.creadoEn) | date: 'dd/MM/yyyy' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
})
export class CuponesComponent {
  private readonly auth = inject(AuthService);
  private readonly coupons = inject(CouponService);

  readonly links = SOCIO_LINKS;
  readonly cupones = signal<Coupon[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');

  readonly disponibles = computed(() => this.cupones().filter((c) => c.estado === 'disponible'));
  readonly historicos = computed(() => this.cupones().filter((c) => c.estado !== 'disponible'));

  constructor() {
    this.cargar();
  }

  descripcion(cupon: Coupon): string {
    return cupon.tipo === 'cumpleanos'
      ? `${cupon.descuentoPorcentaje}% OFF de regalo de cumpleaños`
      : `${cupon.rewardNombre} · ${cupon.costoPuntos} pts`;
  }

  private async cargar(): Promise<void> {
    const uid = this.auth.appUser()?.uid;
    if (!uid) {
      this.cargando.set(false);
      return;
    }

    try {
      this.cupones.set(await this.coupons.misCupones(uid));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }
}
