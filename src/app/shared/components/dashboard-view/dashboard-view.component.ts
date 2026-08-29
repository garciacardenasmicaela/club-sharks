import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MESES_VIGENCIA,
  puntosParaSiguienteTier,
  siguienteTier,
  tierDef,
} from '../../../core/config/club-rules';
import { AppUser } from '../../../core/models/user.model';
import { SettingsService } from '../../../core/services/settings.service';

/**
 * El dashboard visual del socio: nivel, descuento, próximo nivel, actividad y credencial.
 *
 * Vive separado de `PanelComponent` para que el panel de admin pueda mostrar exactamente
 * la misma vista con un socio de ejemplo — así el dueño ve cómo le queda un cambio (el
 * lema del día, por ejemplo) sin tener que loguearse como un socio real.
 */
@Component({
  selector: 'app-dashboard-view',
  imports: [DecimalPipe, RouterLink],
  styleUrl: './dashboard-view.component.scss',
  template: `
    <h1>Hola, {{ socio().nombre }}</h1>
    @if (cargandoLema()) {
      <p class="lema-del-dia cargando"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
    } @else if (lema()) {
      <p class="lema-del-dia">{{ lema() }}</p>
    }

    <div class="grid cols">
      <article class="card destacado">
        <span class="badge" [class]="socio().tier">{{ nivel().nombre }}</span>
        <strong class="numero">{{ socio().puntosDisponibles | number: '1.0-0' }}</strong>
        <span class="muted">puntos disponibles para canjear</span>
      </article>

      <article class="card">
        <h2>Tu descuento</h2>
        @if (nivel().descuento > 0) {
          <strong class="numero">{{ nivel().descuento }}% OFF</strong>
          <span class="muted">fijo en todas tus compras</span>
        } @else {
          <p class="muted sin-margen">
            Todavía no tenés descuento fijo. Sumá puntos para llegar a Silver.
          </p>
        }
        <ul class="beneficios">
          @for (beneficio of nivel().beneficios; track beneficio) {
            <li>{{ beneficio }}</li>
          }
        </ul>
      </article>

      <article class="card">
        <h2>Próximo nivel</h2>
        @if (proximo(); as p) {
          <strong class="numero">{{ faltan() | number: '1.0-0' }}</strong>
          <span class="muted">puntos para llegar a {{ p.nombre }}</span>
          <div class="barra" role="img" [attr.aria-label]="'Progreso hacia ' + p.nombre">
            <span [style.width.%]="progreso()"></span>
          </div>
        } @else {
          <p class="muted sin-margen">Estás en el nivel más alto del club. Bien ahí.</p>
        }
      </article>
    </div>

    <div class="grid cols segunda-fila">
      <article class="card">
        <h2>Tu actividad</h2>
        <dl>
          <div>
            <dt>Puntos de los últimos {{ mesesVigencia }} meses</dt>
            <dd>{{ socio().puntosVigentes | number: '1.0-0' }}</dd>
          </div>
          <div>
            <dt>Puntos acumulados desde siempre</dt>
            <dd>{{ socio().puntosHistoricos | number: '1.0-0' }}</dd>
          </div>
          <div>
            <dt>Última compra</dt>
            <dd>{{ ultimaCompra() }}</dd>
          </div>
        </dl>
        <p class="muted aviso-vigencia">
          Para mantener tu nivel necesitás al menos una compra cada {{ mesesVigencia }} meses.
        </p>
      </article>

      <article class="card">
        <h2>Tu credencial</h2>
        <p class="muted">Presentá tu DNI o tu correo en la caja para sumar puntos.</p>
        <dl>
          <div>
            <dt>DNI</dt>
            <dd class="mono">{{ socio().dni }}</dd>
          </div>
          <div>
            <dt>Correo</dt>
            <dd>{{ socio().email }}</dd>
          </div>
        </dl>
        @if (mostrarAcciones()) {
          <a class="btn" routerLink="/socio/premios">Ver premios</a>
        }
      </article>
    </div>
  `,
})
export class DashboardViewComponent {
  private readonly settings = inject(SettingsService);

  readonly socio = input.required<AppUser>();
  /** En la vista previa de admin no tiene sentido navegar al catálogo real. */
  readonly mostrarAcciones = input(true);
  readonly mesesVigencia = MESES_VIGENCIA;

  readonly nivel = computed(() => tierDef(this.socio().tier));
  readonly proximo = computed(() => siguienteTier(this.socio().tier));
  readonly faltan = computed(() => puntosParaSiguienteTier(this.socio().puntosVigentes));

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
    return fecha ? new Date(fecha).toLocaleDateString('es-AR') : 'Todavía no registraste compras';
  }
}
