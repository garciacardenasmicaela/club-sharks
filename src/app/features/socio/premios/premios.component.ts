import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Reward } from '../../../core/models/reward.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { RewardService } from '../../../core/services/reward.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

@Component({
  selector: 'app-premios',
  imports: [DecimalPipe, RouterLink, IconComponent, InlineAlertComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Catálogo de canjes</span>
        <h1>Premios</h1>
        <p>Convertí tus créditos en productos y experiencias Sharks.</p>
      </div>
      <span class="balance-pill"><strong>{{ saldo() | number: '1.0-0' }}</strong> créditos disponibles</span>
    </div>

    @if (error()) {
      <app-inline-alert>{{ error() }}</app-inline-alert>
    }

    @if (!auth.estaVerificado()) {
      <p class="support-account-note">
        <app-icon [node]="icons.info" [size]="16" />
        <span>Verificá tu correo para poder canjear. <a routerLink="/verificar">Ir a verificación</a></span>
      </p>
    }

    @if (cargando()) {
      <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando premios…</p>
    } @else if (premios().length === 0) {
      <div class="empty-state">
        <span class="empty-icon"><app-icon [node]="icons.gift" [size]="27" /></span>
        <span class="empty-kicker">Catálogo pendiente</span>
        <h2>Tus próximos premios van a aparecer acá.</h2>
        <p>
          El club todavía no cargó premios disponibles. Cuando haya novedades vas a poder ver
          el costo en créditos y canjear desde esta pantalla.
        </p>
      </div>
    } @else {
      <div class="reward-grid">
        @for (premio of premios(); track premio.id) {
          <article class="reward-card surface-card">
            <div>
              <h2>{{ premio.nombre }}</h2>
              @if (premio.fotoUrl) {
                <img class="reward-photo" [src]="premio.fotoUrl" [alt]="premio.nombre" />
              }
              <p>{{ premio.descripcion }}</p>
            </div>
            <div class="reward-meta">
              <strong>{{ premio.costoPuntos | number: '1.0-0' }} créditos</strong>
              @if (premio.stock !== null) {
                <span class="period-chip">Quedan {{ premio.stock }}</span>
              }
            </div>
            <button
              class="primary-action"
              type="button"
              [disabled]="!puedeCanjear(premio) || canjeando() === premio.id"
              (click)="canjear(premio)"
            >
              @if (canjeando() === premio.id) {
                <span class="spinner" aria-hidden="true"></span>
                Canjeando…
              } @else if (saldo() < premio.costoPuntos) {
                Te faltan {{ premio.costoPuntos - saldo() | number: '1.0-0' }} créditos
              } @else {
                Canjear <app-icon [node]="icons.arrowRight" [size]="16" />
              }
            </button>
          </article>
        }
      </div>
    }
  `,
})
export class PremiosComponent {
  readonly auth = inject(AuthService);
  private readonly rewards = inject(RewardService);
  private readonly coupons = inject(CouponService);
  private readonly alerts = inject(AlertService);
  protected readonly icons = icons;

  readonly premios = signal<Reward[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  /** Id del premio que se está canjeando, para deshabilitar solo ese botón. */
  readonly canjeando = signal<string | null>(null);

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

    try {
      const cupon = await this.coupons.canjear(socio, premio);
      // El canje descontó puntos y bajó stock, así que se relee todo.
      await this.auth.recargarFicha();
      this.premios.set(await this.rewards.listar(true));
      this.alerts.ok(
        `¡Canje confirmado! Presentá este código en la caja para retirar ${cupon.rewardNombre}: ${cupon.codigo}.`,
        'También podés verlo cuando quieras en "Mis cupones".',
      );
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Si los créditos ya se descontaron, avisale a soporte antes de reintentar.');
    } finally {
      this.canjeando.set(null);
    }
  }
}
