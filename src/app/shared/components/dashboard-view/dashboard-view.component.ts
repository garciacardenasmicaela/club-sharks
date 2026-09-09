import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  puntosParaSiguienteTier,
  siguienteTier,
  tierDef,
} from '../../../core/config/club-rules';
import { AppUser } from '../../../core/models/user.model';
import { SettingsService } from '../../../core/services/settings.service';
import { enmascararDni, enmascararEmail } from '../../../core/utils/mask';
import { IconComponent } from '../icon/icon.component';
import * as icons from '../icon/lucide-icons';

/**
 * El dashboard visual del socio, porteado del handoff de diseño.
 *
 * Vive separado de `PanelComponent` para que el panel de admin pueda mostrar exactamente
 * la misma vista con un socio de ejemplo — así el dueño ve cómo le queda un cambio (el
 * lema del día, por ejemplo) sin tener que loguearse como un socio real.
 */
@Component({
  selector: 'app-dashboard-view',
  // Sin styleUrl a propósito: el diseño de esta vista vive en src/styles.scss (compartido
  // con el resto del portal, ver el comentario ahí) — este componente no tiene CSS propio.
  imports: [DecimalPipe, RouterLink, IconComponent],
  template: `
    <div class="member-heading">
      <div>
        <span class="member-eyebrow">Resumen de tu cuenta</span>
        <h1>Hola, {{ socio().nombre }}.</h1>
        <p>Todo tu recorrido Sharks, en un solo lugar.</p>
      </div>
      @if (socio().activo) {
        <span class="status-pill"><app-icon [node]="icons.shieldCheck" [size]="16" /> Cuenta activa</span>
      }
    </div>

    <aside class="club-message" aria-label="Mensaje del club">
      <span><app-icon [node]="icons.sparkles" [size]="16" /> Mensaje del club</span>
      @if (cargandoLema()) {
        <p><span class="spinner" aria-hidden="true"></span> Cargando…</p>
      } @else if (lema()) {
        <p>“{{ lema() }}”</p>
      }
    </aside>

    <div class="dashboard-grid">
      <article class="overview-card dashboard-card">
        <div class="overview-top">
          <div>
            <span class="card-kicker">Tu nivel actual</span>
            <h2>{{ nivel().nombre }}</h2>
            <p>{{ copiaNivel() }}</p>
          </div>
          <div class="member-badge" [class]="'badge-' + socio().tier" [attr.aria-label]="'Insignia nivel ' + nivel().nombre">
            <picture><img src="/img/logo-sharks.webp" alt="" width="1200" height="733" /></picture>
            <i aria-hidden="true"></i>
          </div>
        </div>
        <!-- Puntos primero, créditos abajo (pedido explícito): "puntos" define el nivel y
             lo que falta para el próximo, "créditos" es lo que ya se puede gastar — dos
             cosas distintas que antes se confundían al no verse las dos juntas acá. -->
        <div class="level-points">
          <strong>{{ socio().puntosVigentes | number: '1.0-0' }}</strong>
          <span>puntos vigentes<br />definen tu nivel</span>
        </div>
        <div class="points-balance">
          <strong>{{ socio().puntosDisponibles | number: '1.0-0' }}</strong>
          <span>créditos disponibles<br />para canjear</span>
        </div>
        @if (mostrarAcciones()) {
          <a class="inline-action inline-action-light" routerLink="/socio/premios">
            Explorar premios <app-icon [node]="icons.arrowUpRight" [size]="16" />
          </a>
        }
      </article>

      <article class="next-level dashboard-card surface-card">
        <span class="card-icon"><app-icon [node]="icons.trendingUp" [size]="21" /></span>
        <span class="card-kicker">Próximo nivel</span>
        @if (proximo(); as p) {
          <h2>{{ p.nombre }}</h2>
          <p class="next-copy"><strong>{{ faltan() | number: '1.0-0' }}</strong> puntos para desbloquearlo</p>
          <div class="progress-meta"><span>Tu progreso</span><strong>{{ progreso() }}%</strong></div>
          <div
            class="level-progress"
            role="progressbar"
            [attr.aria-label]="'Progreso hacia nivel ' + p.nombre"
            aria-valuemin="0"
            [attr.aria-valuemax]="p.puntosRequeridos"
            [attr.aria-valuenow]="socio().puntosVigentes"
          >
            <span [style.width.%]="progreso()"></span>
          </div>
          <small>Cada compra acreditada te acerca a nuevos beneficios.</small>
        } @else {
          <h2>Nivel máximo</h2>
          <p class="next-copy">Estás en el tope del club.</p>
          <small>Gracias por ser parte de la tribu Sharks.</small>
        }
      </article>

      <article class="member-benefit-card dashboard-card surface-card">
        <span class="card-icon card-icon-soft"><app-icon [node]="icons.badgePercent" [size]="21" /></span>
        <div>
          <span class="card-kicker">Tu beneficio fijo</span>
          @if (nivel().descuento > 0) {
            <h2>{{ nivel().descuento }}% OFF</h2>
            @if (nivel().descuentoTopeMonto; as tope) {
              <p>Descuento fijo en compras de hasta {{ tope | number: '1.0-0' }} pesos, en todas las sucursales.</p>
            } @else {
              <p>Descuento fijo en todas tus compras, en todas las sucursales.</p>
            }
          } @else {
            <h2>Seguí sumando.</h2>
            <p>
              Todavía no tenés un descuento fijo. Como socio {{ nivel().nombre }} accedés a
              promociones generales y sorteos mensuales.
            </p>
          }
        </div>
      </article>

      <article class="activity-card dashboard-card surface-card">
        <div class="card-title-row">
          <div><span class="card-kicker">Actividad y vigencia</span><h2>Tu movimiento</h2></div>
          <span class="period-chip">Últimos {{ mesesVigencia() }} meses</span>
        </div>
        <dl class="activity-list">
          <div><dt>Puntos del período</dt><dd>{{ socio().puntosVigentes | number: '1.0-0' }}</dd></div>
          <div><dt>Puntos históricos</dt><dd>{{ socio().puntosHistoricos | number: '1.0-0' }}</dd></div>
          <div><dt>Última compra</dt><dd>{{ ultimaCompra() }}</dd></div>
        </dl>
        <p class="card-note">
          <app-icon [node]="icons.info" [size]="15" /> Para mantener tu nivel necesitás al menos
          una compra cada {{ mesesVigencia() }} meses.
        </p>
      </article>

      <article class="credential-summary dashboard-card surface-card">
        <div class="card-title-row">
          <div><span class="card-kicker">Acceso rápido</span><h2>Tu credencial</h2></div>
          <span class="card-icon card-icon-soft"><app-icon [node]="icons.scanQrCode" [size]="21" /></span>
        </div>
        <p>Presentá tu DNI o tu carnet digital en caja para sumar puntos.</p>
        <dl class="credential-data">
          <div><dt>DNI</dt><dd>{{ dniEnmascarado() }}</dd></div>
          <div><dt>Correo</dt><dd>{{ emailEnmascarado() }}</dd></div>
        </dl>
        @if (mostrarAcciones()) {
          <a class="primary-action" routerLink="/socio/carnet">
            Ver mi carnet <app-icon [node]="icons.arrowRight" [size]="16" />
          </a>
        }
      </article>
    </div>
  `,
})
export class DashboardViewComponent {
  private readonly settings = inject(SettingsService);
  protected readonly icons = icons;

  readonly socio = input.required<AppUser>();
  /** En la vista previa de admin no tiene sentido navegar a las pantallas reales. */
  readonly mostrarAcciones = input(true);

  readonly nivel = computed(() => tierDef(this.socio().tier));
  /** Ventana de permanencia del nivel actual: 6 meses en Cobre/Silver, 3 en Gold/Elite. */
  readonly mesesVigencia = computed(() => this.nivel().mesesVigencia);
  readonly proximo = computed(() => siguienteTier(this.socio().tier));
  readonly faltan = computed(() => puntosParaSiguienteTier(this.socio().puntosVigentes));
  readonly dniEnmascarado = computed(() => enmascararDni(this.socio().dni));
  readonly emailEnmascarado = computed(() => enmascararEmail(this.socio().email));

  readonly copiaNivel = computed(() => {
    switch (this.socio().tier) {
      case 'cobre':
        return 'El inicio de tu recorrido dentro de la tribu.';
      case 'silver':
        return 'Ya desbloqueaste mejores recompensas.';
      case 'gold':
        return 'Prioridad y promociones únicas te acompañan.';
      default:
        return 'La experiencia Sharks completa, al máximo.';
    }
  });

  /** Avance dentro del tramo entre el nivel actual y el siguiente, en porcentaje. */
  readonly progreso = computed(() => {
    const proximo = this.proximo();
    if (!proximo) return 100;
    const vigentes = this.socio().puntosVigentes;
    const piso = this.nivel().puntosRequeridos;
    const tramo = proximo.puntosRequeridos - piso;
    return tramo > 0 ? Math.min(100, Math.round(((vigentes - piso) / tramo) * 100)) : 0;
  });

  private readonly _lema = signal('');
  readonly lema = this._lema.asReadonly();
  private readonly _cargandoLema = signal(true);
  readonly cargandoLema = this._cargandoLema.asReadonly();

  constructor() {
    // Si falla (red caída, por ejemplo) no hay que dejar el spinner girando para siempre:
    // se cae al lema por defecto igual que si el dueño nunca hubiera cargado uno.
    this.settings
      .cargar()
      .catch(() => undefined)
      .finally(() => {
        this._lema.set(this.settings.lemaVisible());
        this._cargandoLema.set(false);
      });
  }

  ultimaCompra(): string {
    const fecha = this.socio().ultimaCompra;
    return fecha ? new Date(fecha).toLocaleDateString('es-AR') : 'Sin registros';
  }
}
