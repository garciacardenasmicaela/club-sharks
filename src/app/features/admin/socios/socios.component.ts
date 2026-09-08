import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TIERS, tierDef } from '../../../core/config/club-rules';
import { Transaction } from '../../../core/models/transaction.model';
import { AppUser, TierId, nombreCompleto } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

/** Bien por encima de cualquier cantidad realista de socios activos en un buen tiempo —
 *  ver el comentario en `cargar()`. */
const MAX_SOCIOS = 5000;

/** Un DNI (7-9 dígitos) o un correo con forma de correo, tipeado entero — no cualquier
 *  fragmento suelto: dispararía una consulta al servidor en cada letra mientras el
 *  operador todavía está escribiendo un DNI o correo a medio terminar. */
function esDniOEmailCompleto(texto: string): boolean {
  return /^\d{7,9}$/.test(texto) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
}

@Component({
  selector: 'app-socios',
  imports: [DatePipe, DecimalPipe, FormsModule, NgTemplateOutlet, IconComponent, InlineAlertComponent],
  styleUrl: './socios.component.scss',
  template: `
    <section class="page">

      <h1>Socios</h1>
      <p class="lead">{{ socios().length }} socios registrados.</p>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      <div class="card filtros">
        <div class="field sin-margen">
          <label for="filtro">Buscar por nombre, DNI o correo</label>
          <input id="filtro" [(ngModel)]="filtro" placeholder="Escribí para filtrar" />
        </div>
        <div class="field sin-margen">
          <label for="tier">Nivel</label>
          <select id="tier" [(ngModel)]="tierFiltro">
            <option value="">Todos</option>
            @for (tier of tiers; track tier.id) {
              <option [value]="tier.id">{{ tier.nombre }}</option>
            }
          </select>
        </div>
      </div>

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando socios…</p>
      } @else if (filtrados().length === 0) {
        @if (buscandoExacto()) {
          <p class="empty"><span class="spinner" aria-hidden="true"></span> Buscando ese DNI/correo directo en la base…</p>
        } @else {
          <p class="empty">No hay socios que coincidan con el filtro.</p>
        }
      } @else {
        <!-- Tabla completa: de escritorio en adelante. Con 9 columnas + 4 botones de acción
             por fila, forzarla a caber en un teléfono (ocultando columnas, achicando los
             botones) terminaba en filas altísimas y vacías: cada <td> de una fila mide lo
             que pida su celda más alta, así que 4 botones apilados en la columna de
             acciones estiraba TODA la fila aunque el resto del contenido fuera de una sola
             línea. Por eso en mobile se cambia de estructura en vez de comprimir esta. -->
        <div class="table-wrap acotado card solo-escritorio">
          <table>
            <thead>
              <tr>
                <th></th>
                <th>Socio</th>
                <th>Rol</th>
                <th>DNI</th>
                <th>Nivel</th>
                <th class="derecha">Disponibles</th>
                <th class="derecha">Vigentes</th>
                <th>Última compra</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (socio of filtrados(); track socio.uid) {
                <tr>
                  <td>
                    <button
                      class="btn-expandir"
                      type="button"
                      [class.abierto]="expandidos().has(socio.uid)"
                      (click)="alternarExpandido(socio)"
                      [attr.aria-expanded]="expandidos().has(socio.uid)"
                      [attr.aria-label]="'Ver últimas compras de ' + nombre(socio)"
                    >
                      <app-icon [node]="icons.chevronDown" [size]="16" />
                    </button>
                  </td>
                  <td>
                    <strong>{{ nombre(socio) }}</strong>
                    <br /><span class="muted correo">{{ socio.email }} · {{ socio.telefono || 'sin teléfono' }}</span>
                  </td>
                  <td>
                    <span class="badge" [class.ok]="socio.role === 'admin'">
                      {{ socio.role === 'admin' ? 'Admin' : 'Socio' }}
                    </span>
                  </td>
                  <td class="mono">{{ socio.dni }}</td>
                  <td><span class="badge" [class]="socio.tier">{{ nombreTier(socio.tier) }}</span></td>
                  <td class="derecha">{{ socio.puntosDisponibles | number: '1.0-0' }}</td>
                  <td class="derecha">{{ socio.puntosVigentes | number: '1.0-0' }}</td>
                  <td>
                    {{ socio.ultimaCompra ? (socio.ultimaCompra | date: 'dd/MM/yyyy') : '—' }}
                  </td>
                  <td>
                    <ng-container *ngTemplateOutlet="estadoBadge; context: { socio }" />
                  </td>
                  <td>
                    <div class="acciones">
                      <ng-container *ngTemplateOutlet="acciones; context: { socio }" />
                    </div>
                  </td>
                </tr>
                @if (expandidos().has(socio.uid)) {
                  <tr class="fila-expandida">
                    <td [attr.colspan]="10">
                      <ng-container *ngTemplateOutlet="ultimasCompras; context: { socio }" />
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>

        <!-- Lista de tarjetas: solo mobile/tablet angosto (ver .solo-mobile en el scss). -->
        <div class="socios-cards solo-mobile">
          @for (socio of filtrados(); track socio.uid) {
            <article class="card socio-card">
              <div class="socio-card-top">
                <div>
                  <strong>{{ nombre(socio) }}</strong>
                  <br /><span class="muted correo">{{ socio.email }} · {{ socio.telefono || 'sin teléfono' }}</span>
                </div>
                <ng-container *ngTemplateOutlet="estadoBadge; context: { socio }" />
              </div>
              <div class="socio-card-datos">
                <span class="mono">DNI {{ socio.dni }}</span>
                <span class="badge" [class]="socio.tier">{{ nombreTier(socio.tier) }}</span>
                <span class="badge" [class.ok]="socio.role === 'admin'">
                  {{ socio.role === 'admin' ? 'Admin' : 'Socio' }}
                </span>
                <span>{{ socio.puntosDisponibles | number: '1.0-0' }} disponibles</span>
                <span class="muted">{{ socio.puntosVigentes | number: '1.0-0' }} vigentes</span>
              </div>

              <button
                class="btn-expandir con-texto"
                type="button"
                [class.abierto]="expandidos().has(socio.uid)"
                (click)="alternarExpandido(socio)"
                [attr.aria-expanded]="expandidos().has(socio.uid)"
              >
                <app-icon [node]="icons.chevronDown" [size]="16" />
                {{ expandidos().has(socio.uid) ? 'Ocultar últimas compras' : 'Ver últimas compras' }}
              </button>
              @if (expandidos().has(socio.uid)) {
                <ng-container *ngTemplateOutlet="ultimasCompras; context: { socio }" />
              }

              <div class="acciones">
                <ng-container *ngTemplateOutlet="acciones; context: { socio }" />
              </div>
            </article>
          }
        </div>
      }

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Buscá por nombre, DNI o correo, o filtrá por nivel.</li>
          <li>La flecha de cada socio despliega sus últimas 3 compras, con fecha y monto.</li>
          <li>"Recalcular" reaplica la regla de los 6 meses y reacomoda el nivel del socio.</li>
          <li>"Ajustar puntos" suma o resta puntos a mano, por ejemplo para corregir un error.</li>
          <li>"Desactivar" bloquea al socio sin borrar su historial; 🗑 lo elimina para siempre.</li>
        </ul>
      </div>

      <!-- Compartido entre la fila de la tabla de escritorio y la tarjeta de mobile: las
           últimas 3 compras del socio (fecha + monto), pedidas recién al abrir por primera
           vez y cacheadas después — no hace falta un pedido nuevo cada vez que se pliega y
           despliega la misma fila. -->
      <ng-template #ultimasCompras let-socio="socio">
        <div class="ultimas-compras">
          @if (cargandoCompras().has(socio.uid)) {
            <p class="muted"><span class="spinner" aria-hidden="true"></span> Buscando sus últimas compras…</p>
          } @else {
            @let compras = comprasPorSocio()[socio.uid] ?? [];
            @if (compras.length === 0) {
              <p class="muted">Todavía no tiene compras registradas.</p>
            } @else {
              <ul>
                @for (compra of compras; track compra.id) {
                  <li>
                    <span>{{ compra.fecha | date: 'dd/MM/yyyy hh:mm a' }}</span>
                    <span class="monto">\${{ compra.monto | number: '1.0-0' }}</span>
                  </li>
                }
              </ul>
            }
          }
        </div>
      </ng-template>

      <ng-template #estadoBadge let-socio="socio">
        @if (!socio.activo) {
          <span class="badge warn">Inactivo</span>
        } @else if (socio.emailVerificado) {
          <span class="badge ok">Verificado</span>
        } @else {
          <span class="badge warn">Sin verificar</span>
        }
      </ng-template>

      <ng-template #acciones let-socio="socio">
        <button
          class="btn ghost sm"
          type="button"
          [disabled]="ocupado() === socio.uid"
          (click)="recalcular(socio)"
          title="Reaplica la regla de vigencia y reacomoda el nivel"
        >
          @if (accion() === 'recalcular' && ocupado() === socio.uid) {
            <span class="spinner" aria-hidden="true"></span>
          }
          Recalcular
        </button>
        <button
          class="btn ghost sm"
          type="button"
          [disabled]="ocupado() === socio.uid"
          (click)="ajustar(socio)"
        >
          @if (accion() === 'ajustar' && ocupado() === socio.uid) {
            <span class="spinner" aria-hidden="true"></span>
          }
          Ajustar puntos
        </button>
        <button
          class="btn ghost sm"
          type="button"
          [disabled]="ocupado() === socio.uid"
          (click)="alternarActivo(socio)"
        >
          @if (accion() === 'activar' && ocupado() === socio.uid) {
            <span class="spinner" aria-hidden="true"></span>
          }
          {{ socio.activo ? 'Desactivar' : 'Reactivar' }}
        </button>
        <button
          class="btn danger sm btn-icon"
          type="button"
          [disabled]="ocupado() === socio.uid"
          (click)="eliminar(socio)"
          title="Borrar socio definitivamente"
          aria-label="Borrar socio definitivamente"
        >
          @if (accion() === 'eliminar' && ocupado() === socio.uid) {
            <span class="spinner" aria-hidden="true"></span>
          } @else {
            <app-icon [node]="icons.trash2" [size]="16" />
          }
        </button>
      </ng-template>
    </section>
  `,
})
export class SociosComponent {
  private readonly users = inject(UserService);
  private readonly points = inject(PointsService);
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AlertService);
  readonly tiers = TIERS;
  readonly nombre = nombreCompleto;
  protected readonly icons = icons;

  readonly socios = signal<AppUser[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  /** uid del socio sobre el que hay una operación en curso. */
  readonly ocupado = signal<string | null>(null);
  /** Cuál de las acciones de fila está en curso, para mostrar el spinner correcto. */
  readonly accion = signal<'recalcular' | 'ajustar' | 'activar' | 'eliminar' | null>(null);

  readonly filtro = signal('');
  readonly tierFiltro = signal<TierId | ''>('');

  readonly filtrados = computed(() => {
    const texto = this.filtro().trim().toLowerCase();
    const tier = this.tierFiltro();

    return this.socios().filter((s) => {
      if (tier && s.tier !== tier) return false;
      if (!texto) return true;
      return (
        nombreCompleto(s).toLowerCase().includes(texto) ||
        s.dni.includes(texto) ||
        s.email.includes(texto)
      );
    });
  });

  /** Textos de filtro que ya dispararon `buscarExacto` (con o sin resultado), para no
   *  repetir la misma búsqueda en el servidor en cada `computed()` que se recalcula. */
  private readonly yaBuscados = new Set<string>();
  readonly buscandoExacto = signal(false);

  /** uids de los socios con la fila/tarjeta desplegada, mostrando sus últimas compras. */
  readonly expandidos = signal<Set<string>>(new Set());
  /** uids con el pedido de últimas compras en curso, para el spinner de esa fila puntual. */
  readonly cargandoCompras = signal<Set<string>>(new Set());
  /** Cache por uid, así plegar y volver a desplegar la misma fila no vuelve a pedir nada. */
  readonly comprasPorSocio = signal<Record<string, Transaction[]>>({});

  constructor() {
    this.cargar();

    // `listar()` trae como mucho los MAX_SOCIOS más recientes: un socio de hace tiempo
    // (de antes de que hubiera tantas altas nuevas) puede no estar en esa tanda y quedar
    // invisible para este filtro, aunque exista de verdad. Si tipeás algo que parece un DNI
    // o un correo completo y no aparece nada local, se lo busca directo en el servidor
    // (mismo `buscar()` que ya usa "Cargar compra" en Operaciones) y se suma a la lista.
    effect(() => {
      const texto = this.filtro().trim().toLowerCase();
      if (this.filtrados().length > 0 || this.cargando()) return;
      if (!esDniOEmailCompleto(texto) || this.yaBuscados.has(texto)) return;

      this.yaBuscados.add(texto);
      this.buscarExacto(texto);
    });
  }

  nombreTier(tier: TierId): string {
    return tierDef(tier).nombre;
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      // MAX_SOCIOS bien por encima de lo que va a tener el club en un buen tiempo: manejar
      // unos pocos miles de fichas chicas en un solo query sigue siendo liviano, y deja
      // mucho margen antes de que "buscarExacto" (ver el effect de arriba) tenga que hacer
      // el trabajo de encontrar a alguien que quedó afuera de esta carga inicial.
      this.socios.set(await this.users.listar({ max: MAX_SOCIOS }));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  /** Busca por DNI/correo exacto directo en el servidor, para el caso de un socio que
   *  quedó afuera de la carga inicial (ver el `effect` del constructor). */
  private async buscarExacto(texto: string): Promise<void> {
    this.buscandoExacto.set(true);
    try {
      const encontrados = await this.users.buscar(texto);
      if (encontrados.length === 0) return;

      const existentes = new Set(this.socios().map((s) => s.uid));
      const nuevos = encontrados.filter((s) => !existentes.has(s.uid));
      if (nuevos.length > 0) this.socios.set([...this.socios(), ...nuevos]);
    } catch {
      // Best-effort: si falla, el socio simplemente sigue sin aparecer — no tiene sentido
      // mostrar un error por una búsqueda de respaldo que ni el operador pidió a propósito.
    } finally {
      this.buscandoExacto.set(false);
    }
  }

  /**
   * Pliega/despliega las últimas compras de un socio. La primera vez que se despliega pide
   * su historial reciente (`PointsService.historial`, el mismo que usa el socio para ver
   * sus propios movimientos) y se queda con las últimas 3 de tipo "compra" — el historial
   * puede traer canjes/ajustes/puntos de cumpleaños mezclados en el medio, así que no
   * alcanza con quedarse con los primeros 3 resultados tal cual vienen.
   */
  async alternarExpandido(socio: AppUser): Promise<void> {
    const abiertos = new Set(this.expandidos());
    if (abiertos.has(socio.uid)) {
      abiertos.delete(socio.uid);
      this.expandidos.set(abiertos);
      return;
    }
    abiertos.add(socio.uid);
    this.expandidos.set(abiertos);

    if (this.comprasPorSocio()[socio.uid]) return; // ya en caché de una vez anterior

    const cargando = new Set(this.cargandoCompras());
    cargando.add(socio.uid);
    this.cargandoCompras.set(cargando);

    try {
      const movimientos = await this.points.historial(socio.uid, 30);
      const compras = movimientos.filter((m) => m.tipo === 'compra').slice(0, 3);
      this.comprasPorSocio.set({ ...this.comprasPorSocio(), [socio.uid]: compras });
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      const actualizado = new Set(this.cargandoCompras());
      actualizado.delete(socio.uid);
      this.cargandoCompras.set(actualizado);
    }
  }

  /** Reaplica la regla de los 6 meses a un socio puntual. */
  async recalcular(socio: AppUser): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(socio.uid);
    this.accion.set('recalcular');
    this.error.set('');

    try {
      const tier = await this.points.recalcularVigencia(socio.uid);
      this.alerts.ok(`${nombreCompleto(socio)} quedó en nivel ${tierDef(tier).nombre}.`);
      await this.cargar();
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Si el nivel sigue sin verse bien, avisale a soporte.');
    } finally {
      this.ocupado.set(null);
      this.accion.set(null);
    }
  }

  async ajustar(socio: AppUser): Promise<void> {
    // Aclaración previa con el AlertComponent, no un window.alert(): en Operaciones se
    // "carga una compra", acá se pisa directamente el TOTAL de puntos del socio — son
    // acciones distintas y fáciles de confundir si no se lo decimos antes de pedir el monto.
    await this.alerts.avisar(
      `Vas a modificar el total de puntos de ${nombreCompleto(socio)}, no a cargar una compra nueva.`,
      'Usá esto solo para corregir un error puntual.',
    );

    const ingresado = prompt(
      `Ajuste de puntos para ${nombreCompleto(socio)}.\nUsá un número negativo para descontar.`,
      '0',
    );
    if (ingresado === null) return;

    const puntos = Number(ingresado);
    if (!Number.isInteger(puntos) || puntos === 0) {
      this.alerts.error('El ajuste tiene que ser un número entero distinto de cero.');
      return;
    }

    const motivo = prompt('Motivo del ajuste (queda en el historial del socio):') ?? '';
    if (!motivo.trim()) {
      this.alerts.error('El ajuste necesita un motivo.');
      return;
    }

    if (this.ocupado()) return;
    this.ocupado.set(socio.uid);
    this.accion.set('ajustar');
    this.error.set('');

    try {
      await this.points.ajustar(socio.uid, puntos, motivo.trim(), this.auth.appUser()!.uid);
      this.alerts.ok(`Ajuste aplicado a ${nombreCompleto(socio)}.`);
      await this.cargar();
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el ajuste.');
    } finally {
      this.ocupado.set(null);
      this.accion.set(null);
    }
  }

  async alternarActivo(socio: AppUser): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(socio.uid);
    this.accion.set('activar');
    this.error.set('');

    try {
      await this.users.actualizar(socio.uid, { activo: !socio.activo });
      this.alerts.ok(`${nombreCompleto(socio)} quedó ${socio.activo ? 'desactivado' : 'reactivado'}.`);
      await this.cargar();
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.ocupado.set(null);
      this.accion.set(null);
    }
  }

  /**
   * Borrado definitivo: cuenta de Auth, ficha y DNI. Sus compras y cupones quedan en el
   * historial (son el libro contable del club), solo dejan de estar atados a una cuenta
   * viva.
   */
  async eliminar(socio: AppUser): Promise<void> {
    if (this.ocupado()) return;
    if (socio.uid === this.auth.appUser()?.uid) {
      this.alerts.error('No podés borrar tu propia cuenta desde acá.');
      return;
    }
    // AlertService.confirmar(), no window.confirm(): después de varios confirm()/prompt()
    // seguidos en la misma pestaña, Chrome puede silenciarlos por completo (la casilla
    // "Impedir que este sitio cree más cuadros de diálogo") — ahí el botón de borrar deja
    // de mostrar nada, para siempre, sin ningún error ni aviso de qué pasó.
    const confirmado = await this.alerts.confirmar(
      `¿Borrar definitivamente a ${nombreCompleto(socio)}?`,
      {
        sugerencia: 'Se elimina su cuenta y su ficha del club. Esto no se puede deshacer.',
        textoConfirmar: 'Borrar para siempre',
      },
    );
    if (!confirmado) return;

    this.ocupado.set(socio.uid);
    this.accion.set('eliminar');
    this.error.set('');

    try {
      await this.users.eliminar(socio.uid);
      this.socios.update((actuales) => actuales.filter((s) => s.uid !== socio.uid));
      this.alerts.ok(`${nombreCompleto(socio)} fue borrado del club.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el borrado.');
    } finally {
      this.ocupado.set(null);
      this.accion.set(null);
    }
  }
}
