import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { tierDef } from '../../../core/config/club-rules';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { enmascararDni } from '../../../core/utils/mask';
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
        <p>Resumen de tus datos de cuenta en Club Sharks.</p>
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
              <p>Podés actualizar tu teléfono y tu correo. El resto queda fijo por seguridad.</p>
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
              <input id="nombre" [value]="s.nombre" readonly disabled aria-describedby="fijos" />
            </label>
            <label for="apellido">
              <span>Apellido</span>
              <input id="apellido" [value]="s.apellido" readonly disabled aria-describedby="fijos" />
            </label>
            <label for="dni">
              <span>DNI</span>
              <input id="dni" [value]="dniEnmascarado()" readonly disabled aria-describedby="fijos" />
            </label>
            <label for="telefono">
              <span>Teléfono</span>
              <input id="telefono" formControlName="telefono" type="tel" autocomplete="tel" [readonly]="!editando()" />
            </label>
            <label for="email">
              <span>Email</span>
              <input id="email" formControlName="email" type="email" autocomplete="email" [readonly]="!editando()" />
              @if (emailInvalido()) {
                <span class="error">Ingresá un correo válido.</span>
              }
            </label>
          </div>

          <p id="fijos" class="profile-protected-note">
            <app-icon [node]="icons.shieldCheck" [size]="16" /> Para modificar DNI, nombre o apellido
            cargados por error, comunicate con soporte.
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

  readonly form = this.fb.nonNullable.group({
    telefono: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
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

  emailInvalido(): boolean {
    const control = this.form.controls.email;
    return control.invalid && control.touched;
  }

  private cargarForm(s: { telefono: string; email: string }): void {
    this.form.reset({ telefono: s.telefono, email: s.email });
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

  cancelar(s: { telefono: string; email: string }): void {
    this.cargarForm(s);
    this.editando.set(false);
    this.error.set('');
  }

  /**
   * Teléfono va directo a la ficha en Firestore. El correo NO — cambiarEmail() solo manda
   * el enlace de verificación a la dirección nueva, Firebase Auth recién la adopta cuando
   * el socio lo confirma, así que la ficha se refresca sola en el próximo login/recarga,
   * nunca se pisa acá con un valor todavía sin confirmar.
   */
  async guardar(): Promise<void> {
    this.form.markAllAsTouched();
    const s = this.socio();
    if (!s || this.form.invalid || this.guardando()) return;

    this.guardando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      const { telefono, email } = this.form.getRawValue();
      await this.users.actualizar(s.uid, { telefono });

      const emailCambio = email.trim().toLowerCase() !== s.email.trim().toLowerCase();
      if (emailCambio) await this.auth.cambiarEmail(email);

      await this.auth.recargarFicha();
      this.editando.set(false);
      this.aviso.set(
        emailCambio
          ? 'Guardamos tu teléfono. Te enviamos un enlace de confirmación a tu correo nuevo — hasta que lo confirmes, seguís usando el actual para iniciar sesión.'
          : 'Listo, guardamos tus datos.',
      );
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
