import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { tierDef } from '../../../core/config/club-rules';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { enmascararDni, enmascararEmail } from '../../../core/utils/mask';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

@Component({
  selector: 'app-perfil',
  imports: [ReactiveFormsModule, IconComponent, RouterLink],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Tu cuenta personal</span>
        <h1>Mi perfil</h1>
        <p>Consultá y mantené actualizados tus datos básicos de Club Sharks.</p>
      </div>
      <span class="status-pill"><app-icon [node]="icons.shieldCheck" [size]="16" /> Datos protegidos</span>
    </div>

    @if (socio(); as s) {
      <div class="profile-layout">
        <aside class="profile-summary" aria-label="Resumen de perfil">
          <div class="profile-avatar" aria-hidden="true">{{ s.nombre.charAt(0) }}</div>
          <span class="profile-level">Nivel {{ nivel(s.tier) }}</span>
          <h2>{{ s.nombre }} {{ s.apellido }}</h2>
          <p>Miembro de la comunidad Club Sharks.</p>
          <dl>
            <div>
              <dt>Estado</dt>
              <dd><span class="profile-live-dot" aria-hidden="true"></span> {{ s.activo ? 'Cuenta activa' : 'Cuenta inactiva' }}</dd>
            </div>
            <div><dt>Fecha de alta</dt><dd>{{ fechaAlta(s.creadoEn) }}</dd></div>
            <div><dt>Correo verificado</dt><dd>{{ s.emailVerificado ? 'Sí' : 'No' }}</dd></div>
          </dl>
          <a class="secondary-action" routerLink="/socio/soporte">
            Necesito ayuda <app-icon [node]="icons.arrowUpRight" [size]="16" />
          </a>
        </aside>

        <form class="profile-form surface-card" [formGroup]="form" (ngSubmit)="guardar()">
          <div class="profile-form-head">
            <div>
              <span class="card-kicker">Información personal</span>
              <h2>Datos básicos</h2>
              <p>Los datos enmascarados protegen tu identidad en esta vista.</p>
            </div>
            <button
              class="secondary-action profile-edit"
              type="button"
              [class.is-editing]="editando()"
              [attr.aria-pressed]="editando()"
              (click)="alternarEdicion()"
            >
              <app-icon [node]="icons.userRound" [size]="16" /><span>{{ editando() ? 'Cancelar edición' : 'Editar datos' }}</span>
            </button>
          </div>

          <div class="profile-fields">
            <label for="nombre">
              <span>Nombre</span>
              <input id="nombre" formControlName="nombre" autocomplete="given-name" [readonly]="!editando()" />
            </label>
            <label for="apellido">
              <span>Apellido</span>
              <input id="apellido" formControlName="apellido" autocomplete="family-name" [readonly]="!editando()" />
            </label>
            <label for="dni">
              <span>DNI</span>
              <input id="dni" [value]="dniEnmascarado()" readonly aria-describedby="protegido" />
            </label>
            <label for="email">
              <span>Email</span>
              <input id="email" [value]="emailEnmascarado()" readonly aria-describedby="protegido" />
            </label>
            <label for="telefono">
              <span>Teléfono</span>
              <input id="telefono" formControlName="telefono" type="tel" autocomplete="tel" [readonly]="!editando()" />
            </label>
          </div>

          <p id="protegido" class="profile-protected-note">
            <app-icon [node]="icons.shieldCheck" [size]="16" /> DNI y email se muestran protegidos. Para
            modificarlos, contactá a soporte técnico.
          </p>

          @if (error()) {
            <p class="alert error" role="alert">{{ error() }}</p>
          }

          @if (editando()) {
            <div class="profile-actions">
              <button class="secondary-action" type="button" [disabled]="guardando()" (click)="cancelar(s)">Cancelar</button>
              <button class="primary-action" type="submit" [disabled]="form.invalid || guardando()">
                @if (guardando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ guardando() ? 'Guardando…' : 'Guardar cambios' }}
              </button>
            </div>
          }
          @if (aviso()) {
            <p class="profile-status" role="status" aria-live="polite">{{ aviso() }}</p>
          }
        </form>
      </div>
    }
  `,
})
export class PerfilComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  protected readonly icons = icons;

  readonly socio = this.auth.appUser;
  readonly editando = signal(false);
  readonly guardando = signal(false);
  readonly error = signal('');
  readonly aviso = signal('');

  readonly dniEnmascarado = computed(() => enmascararDni(this.socio()?.dni ?? ''));
  readonly emailEnmascarado = computed(() => enmascararEmail(this.socio()?.email ?? ''));

  readonly form = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    apellido: ['', Validators.required],
    telefono: ['', Validators.required],
  });

  constructor() {
    // effect(), no una simple lectura en el constructor: appUser() todavía puede estar en
    // null en el momento exacto en que se instancia el componente (la ficha se resuelve
    // async al cargar la app) — con una lectura de una sola vez, si el socio no había
    // llegado todavía, el formulario se quedaba vacío para siempre, sin reaccionar a que
    // los datos llegaran después. También reacciona a recargarFicha() tras guardar, así el
    // formulario refleja lo recién guardado — pero no mientras se está editando, para no
    // pisar cambios sin guardar.
    effect(() => {
      const s = this.socio();
      if (s && !this.editando()) this.cargarForm(s);
    });
  }

  nivel(tier: Parameters<typeof tierDef>[0]): string {
    return tierDef(tier).nombre;
  }

  /**
   * Date nativo en vez de DatePipe con locale 'es-AR': Angular no trae los datos de esa
   * locale registrados (haría falta un registerLocaleData de más en el bootstrap), y sin
   * eso el pipe tira NG0701 y se rompe el render de toda la tarjeta — exactamente lo mismo
   * que ya se resuelve con Date nativo en carnet.component.ts y dashboard-view.component.ts.
   */
  fechaAlta(fechaIso: string): string {
    return new Date(fechaIso).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  }

  private cargarForm(s: { nombre: string; apellido: string; telefono: string }): void {
    this.form.reset({ nombre: s.nombre, apellido: s.apellido, telefono: s.telefono });
  }

  alternarEdicion(): void {
    if (this.editando()) {
      const s = this.socio();
      if (s) this.cargarForm(s);
    }
    this.editando.set(!this.editando());
    this.aviso.set('');
    this.error.set('');
  }

  cancelar(s: { nombre: string; apellido: string; telefono: string }): void {
    this.cargarForm(s);
    this.editando.set(false);
    this.error.set('');
  }

  async guardar(): Promise<void> {
    this.form.markAllAsTouched();
    const uid = this.socio()?.uid;
    if (!uid || this.form.invalid || this.guardando()) return;

    this.guardando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      const { nombre, apellido, telefono } = this.form.getRawValue();
      await this.users.actualizar(uid, { nombre, apellido, telefono });
      await this.auth.recargarFicha();
      this.editando.set(false);
      this.aviso.set('Listo, guardamos tus datos.');
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
