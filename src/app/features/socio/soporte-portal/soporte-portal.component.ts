import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { SoporteTicket } from '../../../core/models/soporte-ticket.model';
import { SoporteService } from '../../../core/services/soporte.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

/**
 * Soporte con seguimiento, para cualquier sesión iniciada (socio o admin) — la identidad
 * sale de la sesión (nadie la tipea) y las solicitudes quedan listadas acá abajo, a
 * diferencia del formulario público (/soporte), que es solo para quien no puede ni entrar
 * a su cuenta. Se monta tanto en /socio/soporte como en /admin/soporte (app.routes.ts):
 * es el mismo componente, no una copia — por eso el copy de acá no asume un rol
 * particular.
 */
@Component({
  selector: 'app-soporte-portal',
  imports: [ReactiveFormsModule, DatePipe, IconComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Ayuda exclusiva para tu cuenta</span>
        <h1>Soporte</h1>
        <p>Tu canal directo con el equipo Sharks: contanos qué pasó y te respondemos por correo.</p>
      </div>
      <span class="status-pill support-time-pill">
        <app-icon [node]="icons.info" [size]="16" /> Respuesta en menos de 24 h
      </span>
    </div>

    <div class="client-support-layout">
      <aside class="client-support-info">
        <span class="support-hero-icon"><app-icon [node]="icons.lifeBuoy" [size]="28" /></span>
        <span class="card-kicker">Atención directa</span>
        <h2>Estamos para ayudarte.</h2>
        <p>Contanos el problema con el mayor detalle posible. Tu identidad ya está asociada a esta solicitud.</p>
        <dl>
          <div><dt>Alcance</dt><dd>Problemas técnicos</dd></div>
          @if (socio(); as s) {
            <div><dt>Cuenta asociada</dt><dd>{{ s.nombre }} · {{ auth.esAdmin() ? 'Administrador' : s.tier }}</dd></div>
          }
          <div><dt>Respuesta</dt><dd>Al email registrado</dd></div>
        </dl>
        <div class="support-tip">
          <strong>Para agilizar la respuesta</strong>
          <p>Incluí qué estabas intentando hacer, qué ocurrió y el dispositivo o navegador utilizado.</p>
        </div>
      </aside>

      <form class="client-support-form surface-card" (ngSubmit)="enviar()">
        <div class="support-form-title">
          <span class="card-kicker">Nueva solicitud</span>
          <h2>Contanos qué pasó.</h2>
          <p>Los campos marcados con * son obligatorios.</p>
        </div>

        <div class="client-support-fields" [formGroup]="form">
          <label for="tipo">
            <span>Tipo de problema *</span>
            <select id="tipo" formControlName="tipo">
              <option value="">Seleccioná una opción</option>
              <option value="Acceso a mi cuenta">Acceso a mi cuenta</option>
              <option value="Puntos o movimientos">Puntos o movimientos</option>
              <option value="Carnet digital">Carnet digital</option>
              <option value="Cupón o premio">Cupón o premio</option>
              <option value="Datos de mi perfil">Datos de mi perfil</option>
              <option value="Otro problema técnico">Otro problema técnico</option>
            </select>
          </label>
          <label for="asunto">
            <span>Asunto *</span>
            <input id="asunto" formControlName="asunto" maxlength="80" placeholder="Resumen breve del problema" />
          </label>
          <label for="dispositivo">
            <span>Dispositivo o navegador</span>
            <input id="dispositivo" formControlName="dispositivo" placeholder="Ej.: iPhone, Android, Chrome" />
          </label>
          <label for="sucursal">
            <span>Sucursal relacionada</span>
            <select id="sucursal" formControlName="sucursal">
              <option value="">No aplica</option>
              <option value="San Miguel de Tucumán">San Miguel de Tucumán</option>
              <option value="Yerba Buena">Yerba Buena</option>
              <option value="Concepción">Concepción</option>
            </select>
          </label>
          <label class="support-detail" for="detalle">
            <span>Detalle del problema *</span>
            <textarea
              id="detalle"
              formControlName="detalle"
              placeholder="Explicanos qué estabas intentando hacer, qué ocurrió y si apareció algún mensaje de error."
            ></textarea>
          </label>
        </div>

        @if (socio(); as s) {
          <div class="support-account-note">
            <app-icon [node]="icons.info" [size]="16" />
            <p>La respuesta se enviará a tu correo asociado: <strong>{{ s.email }}</strong></p>
          </div>
        }

        <button class="primary-action client-support-submit" type="submit" [disabled]="form.invalid || enviando()">
          @if (enviando()) {
            <span class="spinner" aria-hidden="true"></span>
          }
          {{ enviando() ? 'Enviando…' : 'Preparar solicitud' }}
          @if (!enviando()) {
            <app-icon [node]="icons.arrowRight" [size]="16" />
          }
        </button>
      </form>
    </div>

    <section class="support-history surface-card" aria-labelledby="support-history-title">
      <div><span class="card-kicker">Seguimiento</span><h2 id="support-history-title">Mis solicitudes</h2></div>

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
      } @else if (solicitudes().length === 0) {
        <div class="support-history-empty">
          <span><app-icon [node]="icons.info" [size]="20" /></span>
          <div>
            <strong>No tenés solicitudes abiertas.</strong>
            <p>Cuando envíes un caso vas a poder consultar aquí su estado y última actualización.</p>
          </div>
        </div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Asunto</th>
                <th>Tipo</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (ticket of solicitudes(); track ticket.id) {
                <tr>
                  <td>{{ ticket.creadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>{{ ticket.asunto }}</td>
                  <td>{{ ticket.tipo ?? '—' }}</td>
                  <td>
                    <span class="badge" [class.ok]="ticket.estado === 'resuelto'" [class.warn]="ticket.estado === 'abierto'">
                      {{ ticket.estado }}
                    </span>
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
export class SoportePortalComponent {
  private readonly fb = inject(FormBuilder);
  protected readonly auth = inject(AuthService);
  private readonly soporteService = inject(SoporteService);
  private readonly alerts = inject(AlertService);
  protected readonly icons = icons;

  readonly socio = this.auth.appUser;
  readonly enviando = signal(false);
  readonly cargando = signal(true);
  readonly solicitudes = signal<SoporteTicket[]>([]);

  readonly form = this.fb.nonNullable.group({
    tipo: ['', Validators.required],
    asunto: ['', Validators.required],
    dispositivo: [''],
    sucursal: [''],
    detalle: ['', [Validators.required, Validators.minLength(15)]],
  });

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    const uid = this.socio()?.uid;
    if (!uid) {
      this.cargando.set(false);
      return;
    }
    try {
      this.solicitudes.set(await this.soporteService.misSolicitudes(uid));
    } catch {
      // El historial es un extra, no bloqueamos la pantalla si falla la lectura.
    } finally {
      this.cargando.set(false);
    }
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) return;

    this.enviando.set(true);

    try {
      const { tipo, asunto, dispositivo, sucursal, detalle } = this.form.getRawValue();
      await this.soporteService.enviar({ asunto, cuerpo: detalle, tipo, sucursal, dispositivo });
      this.form.reset({ tipo: '', asunto: '', dispositivo: '', sucursal: '', detalle: '' });
      await this.cargar();
      this.alerts.ok('Listo, recibimos tu solicitud. Te vamos a responder por correo.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Probá de nuevo en unos minutos, o escribinos por Instagram mientras tanto.');
    } finally {
      this.enviando.set(false);
    }
  }
}
