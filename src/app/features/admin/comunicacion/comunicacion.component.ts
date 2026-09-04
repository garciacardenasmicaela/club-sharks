import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TIERS } from '../../../core/config/club-rules';
import { Campaign } from '../../../core/models/notification.model';
import { TierId } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SettingsService } from '../../../core/services/settings.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';

@Component({
  selector: 'app-comunicacion',
  imports: [DatePipe, ReactiveFormsModule, InlineAlertComponent],
  styleUrl: './comunicacion.component.scss',
  template: `
    <section class="page">

      <h1>Comunicación</h1>
      <p class="lead">Lema del club, envíos masivos y saludos de cumpleaños.</p>

      <app-inline-alert tipo="info">
        Los cumpleaños se acreditan solos todos los días. El botón de abajo sirve para forzar la
        corrida del día si hace falta.
      </app-inline-alert>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
      } @else {
      <div class="grid columnas">
        <article class="card">
          <h2>Lema del club</h2>
          <p class="muted descripcion-card">
            Se muestra en el panel de todos los socios. Si lo dejás vacío, aparece el mensaje
            predeterminado.
          </p>

          <form [formGroup]="lemaForm" (ngSubmit)="guardarLema()">
            <div class="field">
              <label for="lema">Mensaje</label>
              <input id="lema" formControlName="lema" placeholder="Bienvenido al Club Sharks." />
            </div>
            <button class="btn" type="submit" [disabled]="lemaForm.invalid || guardandoLema()">
              @if (guardandoLema()) {
                <span class="spinner" aria-hidden="true"></span>
              }
              {{ guardandoLema() ? 'Guardando…' : 'Guardar lema' }}
            </button>
          </form>
        </article>

        <article class="card">
          <h2>Cumpleaños</h2>
          <p class="muted descripcion-card">
            Los puntos de regalo se acreditan solos todos los días. Ajustá acá cuántos son, o
            forzá la corrida de hoy si hace falta.
          </p>

          <form [formGroup]="cumpleanosForm" (ngSubmit)="guardarPuntosCumpleanos()">
            <div class="field">
              <label for="puntosCumpleanos">Puntos de regalo por cumpleaños</label>
              <input id="puntosCumpleanos" type="number" formControlName="puntosCumpleanos" min="0" />
              @if (invalido(cumpleanosForm, 'puntosCumpleanos')) {
                <span class="error">Ingresá un número de puntos, 0 o más.</span>
              }
            </div>
            <button
              class="btn ghost"
              type="submit"
              [disabled]="cumpleanosForm.invalid || guardandoPuntosCumpleanos()"
            >
              @if (guardandoPuntosCumpleanos()) {
                <span class="spinner" aria-hidden="true"></span>
              }
              {{ guardandoPuntosCumpleanos() ? 'Guardando…' : 'Guardar puntos' }}
            </button>
          </form>

          <button
            class="btn corrida"
            type="button"
            [disabled]="corriendoCumples()"
            (click)="correrCumples()"
          >
            @if (corriendoCumples()) {
              <span class="spinner" aria-hidden="true"></span>
            }
            {{ corriendoCumples() ? 'Procesando…' : 'Ejecutar corrida de hoy' }}
          </button>
        </article>

        <article class="card ancha">
          <h2>Envío masivo</h2>

          <form [formGroup]="campanaForm" (ngSubmit)="enviarCampana()">
            <div class="field">
              <label for="asunto">Asunto</label>
              <input id="asunto" formControlName="asunto" />
              @if (invalido(campanaForm, 'asunto')) {
                <span class="error">Ingresá el asunto del correo.</span>
              }
            </div>

            <div class="field">
              <label for="cuerpo">Mensaje</label>
              <textarea id="cuerpo" formControlName="cuerpo"></textarea>
              @if (invalido(campanaForm, 'cuerpo')) {
                <span class="error">Ingresá el mensaje que van a recibir los socios.</span>
              }
            </div>

            <fieldset class="destinos">
              <legend>Niveles destinatarios</legend>
              <p class="muted">Sin marcar ninguno, va a todos los socios verificados.</p>
              @for (tier of tiers; track tier.id) {
                <label class="check">
                  <input
                    type="checkbox"
                    [checked]="destinos().includes(tier.id)"
                    (change)="alternarDestino(tier.id)"
                  />
                  {{ tier.nombre }}
                </label>
              }
            </fieldset>

            <div class="row">
              <button class="btn" type="submit" [disabled]="campanaForm.invalid || enviando() || guardandoBorrador()">
                @if (enviando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ enviando() ? 'Enviando…' : 'Enviar campaña' }}
              </button>
              <button
                class="btn ghost"
                type="button"
                [disabled]="campanaForm.invalid || enviando() || guardandoBorrador()"
                (click)="guardarBorrador()"
              >
                @if (guardandoBorrador()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ guardandoBorrador() ? 'Guardando…' : 'Guardar borrador' }}
              </button>
            </div>
          </form>
        </article>

        <article class="card ancha">
          <div class="spread encabezado-campanas">
            <h2>Campañas</h2>
            @if (seleccionadas().size > 0) {
              <button class="btn danger sm" type="button" [disabled]="borrandoCampanas()" (click)="borrarSeleccionadas()">
                @if (borrandoCampanas()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                Borrar {{ seleccionadas().size }} seleccionada{{ seleccionadas().size === 1 ? '' : 's' }}
              </button>
            }
          </div>

          @if (campanas().length === 0) {
            <p class="empty">Todavía no hay campañas.</p>
          } @else {
            <div class="table-wrap acotado">
              <table>
                <thead>
                  <tr>
                    <th class="check-col">
                      <input
                        type="checkbox"
                        [checked]="todasSeleccionadas()"
                        (change)="alternarTodas($event)"
                        aria-label="Seleccionar todas las campañas"
                      />
                    </th>
                    <th>Asunto</th>
                    <th>Destino</th>
                    <th>Estado</th>
                    <th class="derecha">Destinatarios</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  @for (campana of campanas(); track campana.id) {
                    <tr>
                      <td class="check-col">
                        <input
                          type="checkbox"
                          [checked]="seleccionadas().has(campana.id)"
                          (change)="alternarSeleccion(campana.id)"
                          [attr.aria-label]="'Seleccionar campaña ' + campana.asunto"
                        />
                      </td>
                      <td>{{ campana.asunto }}</td>
                      <td>{{ campana.tiersDestino.length ? campana.tiersDestino.join(', ') : 'Todos' }}</td>
                      <td>
                        <span class="badge" [class.ok]="campana.estado === 'enviada'">
                          {{ campana.estado }}
                        </span>
                      </td>
                      <td class="derecha">{{ campana.destinatarios }}</td>
                      <td>{{ (campana.enviadaEn ?? campana.creadaEn) | date: 'dd/MM/yyyy HH:mm' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </article>
      </div>
      }

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>El lema aparece en el panel de todos los socios; vacío, se muestra uno por defecto.</li>
          <li>Los puntos de cumpleaños se acreditan solos todos los días; "Ejecutar corrida de hoy" lo fuerza a mano.</li>
          <li>El envío masivo manda un correo a los socios verificados, o solo a los niveles que marques.</li>
          <li>"Guardar borrador" deja la campaña lista sin enviarla todavía.</li>
        </ul>
      </div>
    </section>
  `,
})
export class ComunicacionComponent {
  private readonly fb = inject(FormBuilder);
  private readonly settings = inject(SettingsService);
  private readonly notifications = inject(NotificationService);
  private readonly alerts = inject(AlertService);
  readonly tiers = TIERS;

  readonly cargando = signal(true);
  readonly error = signal('');
  readonly guardandoLema = signal(false);
  readonly guardandoPuntosCumpleanos = signal(false);
  readonly enviando = signal(false);
  readonly guardandoBorrador = signal(false);
  readonly corriendoCumples = signal(false);
  readonly campanas = signal<Campaign[]>([]);
  readonly destinos = signal<TierId[]>([]);
  readonly seleccionadas = signal<Set<string>>(new Set());
  readonly borrandoCampanas = signal(false);

  readonly lemaForm = this.fb.nonNullable.group({
    lema: [''],
  });

  readonly cumpleanosForm = this.fb.nonNullable.group({
    puntosCumpleanos: [1000, [Validators.required, Validators.min(0)]],
  });

  readonly campanaForm = this.fb.nonNullable.group({
    asunto: ['', Validators.required],
    cuerpo: ['', Validators.required],
  });

  /** Id reservado para el envío en curso (o el último que falló): si el admin reintenta
   *  después de un error, "Enviar campaña" reusa este mismo id en vez de armar uno nuevo,
   *  así el servidor puede darse cuenta de que ya se mandó y no reenviarle a todo el mundo
   *  de nuevo — ver el comentario en enviarCampana() de functions/src/campanas.ts. */
  private idCampanaPendiente: string | null = null;

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const settings = await this.settings.cargar();
      this.lemaForm.setValue({ lema: settings.lema });
      this.cumpleanosForm.setValue({ puntosCumpleanos: settings.puntosCumpleanos });
      this.campanas.set(await this.notifications.listarCampanas());
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  invalido(form: { get(campo: string): AbstractControl | null }, campo: string): boolean {
    const control = form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  alternarDestino(tier: TierId): void {
    this.destinos.update((actuales) =>
      actuales.includes(tier) ? actuales.filter((t) => t !== tier) : [...actuales, tier],
    );
  }

  readonly todasSeleccionadas = computed(
    () => this.campanas().length > 0 && this.seleccionadas().size === this.campanas().length,
  );

  alternarSeleccion(id: string): void {
    this.seleccionadas.update((actuales) => {
      const nuevo = new Set(actuales);
      nuevo.has(id) ? nuevo.delete(id) : nuevo.add(id);
      return nuevo;
    });
  }

  alternarTodas(evento: Event): void {
    const marcar = (evento.target as HTMLInputElement).checked;
    this.seleccionadas.set(marcar ? new Set(this.campanas().map((c) => c.id)) : new Set());
  }

  async borrarSeleccionadas(): Promise<void> {
    const ids = [...this.seleccionadas()];
    if (ids.length === 0 || this.borrandoCampanas()) return;

    const confirmado = await this.alerts.confirmar(
      `¿Borrar ${ids.length} campaña${ids.length === 1 ? '' : 's'} para siempre?`,
      { sugerencia: 'Esta acción no se puede deshacer.', textoConfirmar: 'Borrar para siempre' },
    );
    if (!confirmado) return;

    this.borrandoCampanas.set(true);

    try {
      await this.notifications.eliminarCampanas(ids);
      this.campanas.update((actuales) => actuales.filter((c) => !ids.includes(c.id)));
      this.seleccionadas.set(new Set());
      this.alerts.ok(`${ids.length} campaña${ids.length === 1 ? '' : 's'} borrada${ids.length === 1 ? '' : 's'}.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el borrado.');
    } finally {
      this.borrandoCampanas.set(false);
    }
  }

  async guardarLema(): Promise<void> {
    this.lemaForm.markAllAsTouched();
    if (this.lemaForm.invalid || this.guardandoLema()) return;

    this.guardandoLema.set(true);

    try {
      const { lema } = this.lemaForm.getRawValue();
      await this.settings.guardar({ lema });
      this.alerts.ok('Lema guardado.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.guardandoLema.set(false);
    }
  }

  async guardarPuntosCumpleanos(): Promise<void> {
    this.cumpleanosForm.markAllAsTouched();
    if (this.cumpleanosForm.invalid || this.guardandoPuntosCumpleanos()) return;

    this.guardandoPuntosCumpleanos.set(true);

    try {
      const { puntosCumpleanos } = this.cumpleanosForm.getRawValue();
      await this.settings.guardar({ puntosCumpleanos: Number(puntosCumpleanos) });
      this.alerts.ok('Puntos de cumpleaños guardados.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.guardandoPuntosCumpleanos.set(false);
    }
  }

  async enviarCampana(): Promise<void> {
    this.campanaForm.markAllAsTouched();
    if (this.campanaForm.invalid || this.enviando() || this.guardandoBorrador()) return;

    this.enviando.set(true);
    // Mismo id en un reintento (ver el campo idCampanaPendiente): si el primer intento sí
    // había terminado de mandarse del lado del servidor y solo se perdió la respuesta, el
    // servidor lo detecta y devuelve el resultado que ya había quedado guardado, sin volver
    // a mandarle el correo a nadie.
    this.idCampanaPendiente ??= this.notifications.nuevoIdCampana();

    try {
      const { destinatarios } = await this.notifications.enviar(
        { ...this.campanaForm.getRawValue(), tiersDestino: this.destinos() },
        this.idCampanaPendiente,
      );
      this.idCampanaPendiente = null;
      this.campanaForm.reset();
      this.destinos.set([]);
      this.campanas.set(await this.notifications.listarCampanas());
      this.alerts.ok(`Campaña enviada a ${destinatarios} socios.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el envío.');
    } finally {
      this.enviando.set(false);
    }
  }

  async guardarBorrador(): Promise<void> {
    this.campanaForm.markAllAsTouched();
    if (this.campanaForm.invalid || this.guardandoBorrador() || this.enviando()) return;

    this.guardandoBorrador.set(true);

    try {
      await this.notifications.guardarBorrador({
        ...this.campanaForm.getRawValue(),
        tiersDestino: this.destinos(),
      });
      this.campanaForm.reset();
      this.destinos.set([]);
      this.campanas.set(await this.notifications.listarCampanas());
      this.alerts.ok('Borrador guardado.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.guardandoBorrador.set(false);
    }
  }

  async correrCumples(): Promise<void> {
    this.corriendoCumples.set(true);

    try {
      const corrida = await this.notifications.correrCumpleanos();
      this.alerts.ok(
        corrida.socios.length === 0
          ? 'Hoy no cumple años ningún socio.'
          : `${corrida.socios.length} socios recibieron ${corrida.puntosPorSocio} puntos de regalo.`,
      );
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar la corrida.');
    } finally {
      this.corriendoCumples.set(false);
    }
  }
}
