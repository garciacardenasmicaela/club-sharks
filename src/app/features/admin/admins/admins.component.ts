import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MovimientoAdmin, TipoMovimientoAdmin } from '../../../core/models/movimiento-admin.model';
import { AppUser, nombreCompleto } from '../../../core/models/user.model';
import { MovimientoAdminService } from '../../../core/services/movimiento-admin.service';
import { UserService } from '../../../core/services/user.service';
import { aFechaArgentina } from '../../../core/utils/fecha-argentina';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

const MESES_HACIA_ATRAS = 12;

const NOMBRES_MES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const ETIQUETAS_TIPO: Record<TipoMovimientoAdmin, string> = {
  compra: 'Compra',
  ajustePuntos: 'Ajuste de puntos',
  activarSocio: 'Alta',
  desactivarSocio: 'Baja',
  eliminarSocio: 'Borrado',
};

interface ResumenAdmin {
  admin: AppUser;
  movimientos: MovimientoAdmin[];
  compras: { cantidad: number; total: number };
  ajustes: { cantidad: number; puntos: number };
  activaciones: number;
  desactivaciones: number;
  borrados: number;
}

/**
 * Historial de auditoría de admins. Visible solo para el admin de admins (superAdminGuard):
 * qué compras cargó cada admin, qué ajustes de puntos hizo, y si activó/desactivó o borró
 * algún socio, mes a mes — para que ningún admin de local pueda decir "no fui yo".
 *
 * Los datos ya vienen armados desde `historialAdmin` (ver functions/src/historial-admin.ts);
 * acá solo se agrupan por admin y por mes, igual que MetricsService agrupa la facturación —
 * el volumen de un club como este no justifica todavía mover esto a agregados de backend.
 */
@Component({
  selector: 'app-admins',
  imports: [DatePipe, DecimalPipe, FormsModule, IconComponent, InlineAlertComponent],
  styleUrl: './admins.component.scss',
  template: `
    <section class="page">

      <h1>Admin</h1>
      <p class="lead">Historial de auditoría: qué cargó, ajustó o borró cada admin, mes a mes.</p>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      <div class="card filtros">
        <div class="field sin-margen">
          <label for="mes">Mes</label>
          <select id="mes" [(ngModel)]="mesElegido">
            @for (mes of mesesDisponibles(); track mes.clave) {
              <option [value]="mes.clave">{{ mes.etiqueta }}</option>
            }
          </select>
        </div>
      </div>

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
      } @else if (admins().length === 0) {
        <p class="empty">Todavía no asignaste ningún admin. Hacelo desde Socios.</p>
      } @else {
        <div class="admins-cards">
          @for (fila of resumenDelMes(); track fila.admin.uid) {
            <article class="card admin-card">
              <div class="admin-card-top">
                <div>
                  <strong>{{ nombre(fila.admin) }}</strong>
                  <br /><span class="muted correo">{{ fila.admin.email }}</span>
                </div>
                <span class="badge" [class.ok]="fila.movimientos.length > 0">
                  {{ fila.movimientos.length }} movimiento{{ fila.movimientos.length === 1 ? '' : 's' }}
                </span>
              </div>

              <div class="admin-card-datos">
                <span
                  >{{ fila.compras.cantidad }} compra{{ fila.compras.cantidad === 1 ? '' : 's' }}
                  <span class="muted">(\${{ fila.compras.total | number: '1.0-0' }})</span></span
                >
                <span
                  >{{ fila.ajustes.cantidad }} ajuste{{ fila.ajustes.cantidad === 1 ? '' : 's' }} de puntos
                  <span class="muted"
                    >({{ fila.ajustes.puntos > 0 ? '+' : '' }}{{ fila.ajustes.puntos | number: '1.0-0' }} pts)</span
                  ></span
                >
                <span>{{ fila.activaciones }} alta{{ fila.activaciones === 1 ? '' : 's' }}</span>
                <span>{{ fila.desactivaciones }} baja{{ fila.desactivaciones === 1 ? '' : 's' }}</span>
                <span>{{ fila.borrados }} borrado{{ fila.borrados === 1 ? '' : 's' }}</span>
              </div>

              @if (fila.movimientos.length > 0) {
                <button
                  class="btn-expandir con-texto"
                  type="button"
                  [class.abierto]="expandidos().has(fila.admin.uid)"
                  (click)="alternarExpandido(fila.admin.uid)"
                  [attr.aria-expanded]="expandidos().has(fila.admin.uid)"
                >
                  <app-icon [node]="icons.chevronDown" [size]="16" />
                  {{ expandidos().has(fila.admin.uid) ? 'Ocultar movimientos' : 'Ver movimientos' }}
                </button>

                @if (expandidos().has(fila.admin.uid)) {
                  <ul class="movimientos-lista">
                    @for (m of fila.movimientos; track m.id) {
                      <li>
                        <span class="fecha">{{ m.fecha | date: 'dd/MM/yyyy hh:mm a' }}</span>
                        <span class="badge" [class.warn]="esSensible(m.tipo)" [class.ok]="!esSensible(m.tipo)">
                          {{ etiquetaTipo(m.tipo) }}
                        </span>
                        <span class="socio">{{ m.socioNombre }}</span>
                        <span class="muted detalle">{{ m.detalle }}</span>
                      </li>
                    }
                  </ul>
                }
              }
            </article>
          }
        </div>
      }

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Elegí el mes para ver qué hizo cada admin ese mes.</li>
          <li>"Compras" son las que cada admin cargó desde Operaciones.</li>
          <li>"Ajustes de puntos" son los cambios manuales que hizo desde Socios.</li>
          <li>"Altas"/"Bajas" son activar/desactivar una cuenta; "Borrados", cuentas eliminadas para siempre.</li>
          <li>Para asignar o sacarle el rol de admin a alguien, andá a Socios — ese botón aparece solo para vos.</li>
        </ul>
      </div>
    </section>
  `,
})
export class AdminsComponent {
  private readonly users = inject(UserService);
  private readonly movimientosService = inject(MovimientoAdminService);
  protected readonly icons = icons;
  readonly nombre = nombreCompleto;

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly admins = signal<AppUser[]>([]);
  readonly movimientos = signal<MovimientoAdmin[]>([]);
  /** uids de admin con la tarjeta desplegada, mostrando el detalle de sus movimientos. */
  readonly expandidos = signal<Set<string>>(new Set());

  readonly mesElegido = signal(this.claveMes(aFechaArgentina(new Date())));

  readonly mesesDisponibles = computed(() => {
    const hoy = aFechaArgentina(new Date());
    const meses: { clave: string; etiqueta: string }[] = [];
    for (let i = 0; i < MESES_HACIA_ATRAS; i++) {
      const fecha = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1));
      meses.push({ clave: this.claveMes(fecha), etiqueta: this.etiquetaMes(fecha) });
    }
    return meses;
  });

  /** Un resumen por admin (incluidos los que no tuvieron ningún movimiento ese mes), para
   *  que "cero movimientos" también sea un dato visible, no un admin que desaparece. */
  readonly resumenDelMes = computed<ResumenAdmin[]>(() => {
    const mes = this.mesElegido();
    const porAdmin = new Map<string, MovimientoAdmin[]>();
    for (const m of this.movimientos()) {
      if (this.claveMes(aFechaArgentina(new Date(m.fecha))) !== mes) continue;
      const lista = porAdmin.get(m.adminUid) ?? [];
      lista.push(m);
      porAdmin.set(m.adminUid, lista);
    }

    return this.admins().map((admin): ResumenAdmin => {
      const movimientos = (porAdmin.get(admin.uid) ?? [])
        .slice()
        .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
      const compras = movimientos.filter((m) => m.tipo === 'compra');
      const ajustes = movimientos.filter((m) => m.tipo === 'ajustePuntos');

      return {
        admin,
        movimientos,
        compras: { cantidad: compras.length, total: compras.reduce((total, m) => total + (m.monto ?? 0), 0) },
        ajustes: { cantidad: ajustes.length, puntos: ajustes.reduce((total, m) => total + (m.puntos ?? 0), 0) },
        activaciones: movimientos.filter((m) => m.tipo === 'activarSocio').length,
        desactivaciones: movimientos.filter((m) => m.tipo === 'desactivarSocio').length,
        borrados: movimientos.filter((m) => m.tipo === 'eliminarSocio').length,
      };
    });
  });

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const desde = new Date();
      desde.setMonth(desde.getMonth() - MESES_HACIA_ATRAS);
      const [admins, movimientos] = await Promise.all([
        this.users.listarAdmins(),
        this.movimientosService.listarDesde(desde),
      ]);
      this.admins.set(admins);
      this.movimientos.set(movimientos);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  alternarExpandido(uid: string): void {
    const abiertos = new Set(this.expandidos());
    if (abiertos.has(uid)) {
      abiertos.delete(uid);
    } else {
      abiertos.add(uid);
    }
    this.expandidos.set(abiertos);
  }

  etiquetaTipo(tipo: TipoMovimientoAdmin): string {
    return ETIQUETAS_TIPO[tipo];
  }

  /** Baja o borrado se destacan en rojo (mismo criterio que el resto del admin: "warn"
   *  para lo que ameritaría un vistazo con más atención). */
  esSensible(tipo: TipoMovimientoAdmin): boolean {
    return tipo === 'desactivarSocio' || tipo === 'eliminarSocio';
  }

  /** `fecha` ya viene corrida a hora Argentina: se lee con los getters UTC a propósito, para
   *  no volver a aplicar el huso local del navegador encima (mismo criterio que
   *  MetricsService.claveMes). */
  private claveMes(fecha: Date): string {
    return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
  }

  private etiquetaMes(fecha: Date): string {
    const mes = NOMBRES_MES[fecha.getUTCMonth()];
    return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${fecha.getUTCFullYear()}`;
  }
}
