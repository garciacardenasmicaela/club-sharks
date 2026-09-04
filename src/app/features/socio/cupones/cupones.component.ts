import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Coupon } from '../../../core/models/coupon.model';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

type Filtro = 'disponible' | 'usado' | 'vencido';

@Component({
  selector: 'app-cupones',
  imports: [DatePipe, IconComponent, InlineAlertComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Tus canjes</span>
        <h1>Mis cupones</h1>
        <p>Encontrá los códigos que tenés listos para usar en el local.</p>
      </div>
      <span class="status-pill status-neutral">
        <app-icon [node]="icons.ticketCheck" [size]="16" /> {{ disponibles().length }} cupones activos
      </span>
    </div>

    @if (error()) {
      <app-inline-alert>{{ error() }}</app-inline-alert>
    }

    @if (cargando()) {
      <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando cupones…</p>
    } @else {
      <div class="mini-tabs" role="group" aria-label="Estados de cupones">
        <button type="button" [class.is-active]="filtro() === 'disponible'" (click)="filtro.set('disponible')">
          Activos <b>{{ disponibles().length }}</b>
        </button>
        <button type="button" [class.is-active]="filtro() === 'usado'" (click)="filtro.set('usado')">
          Utilizados <b>{{ usados().length }}</b>
        </button>
        <button type="button" [class.is-active]="filtro() === 'vencido'" (click)="filtro.set('vencido')">
          Vencidos <b>{{ vencidos().length }}</b>
        </button>
      </div>

      @if (filtrados().length === 0) {
        <div class="empty-state">
          <span class="empty-icon"><app-icon [node]="icons.ticketCheck" [size]="27" /></span>
          <span class="empty-kicker">{{ tituloVacio() }}</span>
          <h2>{{ copiaVacia() }}</h2>
          <p>
            Podrás mostrarlo desde el celular en la caja y consultar su estado sin buscar
            correos ni capturas.
          </p>
        </div>
      } @else {
        <div class="reward-grid">
          @for (cupon of filtrados(); track cupon.codigo) {
            <article class="reward-card surface-card">
              <div>
                <span class="period-chip">{{ cupon.estado }}</span>
                <h2 class="mono">{{ cupon.codigo }}</h2>
                <p>{{ descripcion(cupon) }}</p>
              </div>
              <span class="reward-meta">
                {{ cupon.estado === 'usado' ? 'Usado el' : 'Vence el' }}
                {{ (cupon.usadoEn ?? cupon.vencimiento) | date: 'dd/MM/yyyy' }}
              </span>
            </article>
          }
        </div>
      }
    }
  `,
})
export class CuponesComponent {
  private readonly auth = inject(AuthService);
  private readonly coupons = inject(CouponService);
  protected readonly icons = icons;

  readonly cupones = signal<Coupon[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly filtro = signal<Filtro>('disponible');

  readonly disponibles = computed(() => this.cupones().filter((c) => c.estado === 'disponible'));
  readonly usados = computed(() => this.cupones().filter((c) => c.estado === 'usado'));
  readonly vencidos = computed(() => this.cupones().filter((c) => c.estado === 'vencido'));

  readonly filtrados = computed(() => this.cupones().filter((c) => c.estado === this.filtro()));

  readonly tituloVacio = computed(() =>
    this.filtro() === 'disponible' ? 'Sin cupones activos' : `Sin cupones ${this.filtro() === 'usado' ? 'utilizados' : 'vencidos'}`,
  );
  readonly copiaVacia = computed(() =>
    this.filtro() === 'disponible'
      ? 'Cuando canjees un premio, su código aparecerá acá.'
      : 'Todavía no hay cupones en este estado.',
  );

  constructor() {
    this.cargar();
  }

  descripcion(cupon: Coupon): string {
    return cupon.tipo === 'cumpleanos'
      ? `${cupon.descuentoPorcentaje}% OFF de regalo de cumpleaños`
      : `${cupon.rewardNombre} · ${cupon.costoPuntos} créditos`;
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
