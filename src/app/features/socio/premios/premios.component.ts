import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Coupon } from '../../../core/models/coupon.model';
import { Reward } from '../../../core/models/reward.model';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { RewardService } from '../../../core/services/reward.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

@Component({
  selector: 'app-premios',
  imports: [DecimalPipe, RouterLink, SubNavComponent],
  styleUrl: './premios.component.scss',
  template: `
    <section class="page">
      <app-sub-nav [links]="links" />

      <div class="spread">
        <div>
          <h1>Premios</h1>
          <p class="lead">Canjeá tus puntos y retirá el premio en el local.</p>
        </div>
        <p class="saldo">
          <strong>{{ saldo() | number: '1.0-0' }}</strong>
          <span class="muted">puntos disponibles</span>
        </p>
      </div>

      @if (error()) {
        <p class="alert error">{{ error() }}</p>
      }

      @if (cuponEmitido(); as cupon) {
        <div class="alert ok emitido">
          <strong>¡Canje confirmado!</strong>
          <p>
            Presentá este código en la caja para retirar
            <strong>{{ cupon.rewardNombre }}</strong
            >:
          </p>
          <p class="codigo mono">{{ cupon.codigo }}</p>
          <a routerLink="/socio/cupones">Ver todos mis cupones</a>
        </div>
      }

      @if (!auth.estaVerificado()) {
        <p class="alert info">
          Verificá tu correo para poder canjear.
          <a routerLink="/verificar">Ir a verificación</a>
        </p>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando premios…</p>
      } @else if (premios().length === 0) {
        <p class="empty">Todavía no hay premios cargados en el catálogo.</p>
      } @else {
        <div class="grid cols">
          @for (premio of premios(); track premio.id) {
            <article class="card premio">
              <h2>{{ premio.nombre }}</h2>
              <p class="muted descripcion">{{ premio.descripcion }}</p>
              <strong class="costo">{{ premio.costoPuntos | number: '1.0-0' }} pts</strong>
              @if (premio.stock !== null) {
                <span class="muted stock">Quedan {{ premio.stock }}</span>
              }
              <button
                class="btn"
                type="button"
                [disabled]="!puedeCanjear(premio) || canjeando() === premio.id"
                (click)="canjear(premio)"
              >
                @if (canjeando() === premio.id) {
                  <span class="spinner" aria-hidden="true"></span>
                  Canjeando…
                } @else if (saldo() < premio.costoPuntos) {
                  Te faltan {{ premio.costoPuntos - saldo() | number: '1.0-0' }} pts
                } @else {
                  Canjear
                }
              </button>
            </article>
          }
        </div>
      }
    </section>
  `,
})
export class PremiosComponent {
  readonly auth = inject(AuthService);
  private readonly rewards = inject(RewardService);
  private readonly coupons = inject(CouponService);

  readonly links = SOCIO_LINKS;
  readonly premios = signal<Reward[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  /** Id del premio que se está canjeando, para deshabilitar solo ese botón. */
  readonly canjeando = signal<string | null>(null);
  readonly cuponEmitido = signal<Coupon | null>(null);

  readonly saldo = computed(() => this.auth.appUser()?.puntosDisponibles ?? 0);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      await this.auth.recargarFicha();
      this.premios.set(await this.rewards.listar(true));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  puedeCanjear(premio: Reward): boolean {
    return this.auth.estaVerificado() && this.saldo() >= premio.costoPuntos;
  }

  async canjear(premio: Reward): Promise<void> {
    const socio = this.auth.appUser();
    if (!socio || this.canjeando()) return;

    this.canjeando.set(premio.id);
    this.error.set('');
    this.cuponEmitido.set(null);

    try {
      this.cuponEmitido.set(await this.coupons.canjear(socio, premio));
      // El canje descontó puntos y bajó stock, así que se relee todo.
      await this.auth.recargarFicha();
      this.premios.set(await this.rewards.listar(true));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.canjeando.set(null);
    }
  }
}
