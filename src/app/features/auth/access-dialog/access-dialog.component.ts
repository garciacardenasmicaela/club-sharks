import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';

/** Las contraseñas tienen que coincidir. Se valida a nivel del grupo, no del campo. */
function passwordsCoinciden(grupo: AbstractControl) {
  const password = grupo.get('password')?.value;
  const repetir = grupo.get('repetirPassword')?.value;
  return password && repetir && password !== repetir ? { noCoinciden: true } : null;
}

/**
 * Modal de acceso/registro, porteado del handoff. A diferencia de /ingresar y /registro
 * (que siguen existiendo como rutas propias, para entrar por URL directa o que el
 * gestor de contraseñas guarde algo con sentido), esto es lo que abren los botones
 * "Ingresar"/"Ser parte" de la landing, sin salir de la página.
 *
 * <dialog nativo en vez de armar el focus trap a mano: showModal() ya deja el foco
 * atrapado adentro y Escape lo cierra solo, gratis y bien.
 */
@Component({
  selector: 'app-access-dialog',
  imports: [ReactiveFormsModule],
  styleUrl: './access-dialog.component.scss',
  template: `
    <dialog #dlg class="access-dialog" aria-labelledby="dialog-title" (close)="alCerrar()" (cancel)="alCerrar()">
      <div class="dialog-shell">
        <div class="dialog-visual" aria-hidden="true">
          <picture class="dialog-visual-media">
            <source srcset="/img/beneficio-outdoor.webp 640w, /img/beneficio-outdoor@2x.webp 960w" sizes="430px" type="image/webp" />
            <img src="/img/beneficio-outdoor.jpg" alt="" width="960" height="1280" />
          </picture>
          <div class="dialog-visual-shade"></div>
          <picture class="dialog-brand-mark">
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="" width="1200" height="733" />
          </picture>
          <div class="dialog-visual-copy"><span>Club Sharks</span><strong>Tu recorrido empieza acá.</strong></div>
        </div>

        <div class="dialog-content">
          <div class="dialog-header">
            <div>
              <span class="dialog-eyebrow">Acceso de socios</span>
              <h2 id="dialog-title">{{ tab() === 'login' ? 'Bienvenido de nuevo.' : 'Bienvenido a la tribu.' }}</h2>
            </div>
            <button class="dialog-close" type="button" aria-label="Cerrar ventana de acceso" (click)="cerrar()">×</button>
          </div>

          <div class="dialog-tabs" role="tablist" aria-label="Elegir acceso o registro" (keydown)="alMoverTab($event)">
            <button
              id="tab-login"
              role="tab"
              type="button"
              [attr.aria-selected]="tab() === 'login'"
              aria-controls="panel-login"
              [tabIndex]="tab() === 'login' ? 0 : -1"
              (click)="tab.set('login')"
            >
              Iniciar sesión
            </button>
            <button
              id="tab-signup"
              role="tab"
              type="button"
              [attr.aria-selected]="tab() === 'signup'"
              aria-controls="panel-signup"
              [tabIndex]="tab() === 'signup' ? 0 : -1"
              (click)="tab.set('signup')"
            >
              Registrarme
            </button>
          </div>

          @if (error()) {
            <p class="field-error" role="alert">{{ error() }}</p>
          }

          @if (tab() === 'login') {
            <div id="panel-login" class="dialog-panel is-active" role="tabpanel" aria-labelledby="tab-login">
              <form [formGroup]="loginForm" (ngSubmit)="enviarLogin()">
                <div class="field">
                  <label for="login-email">Email</label>
                  <input id="login-email" type="email" formControlName="email" autocomplete="username" placeholder="Ingresá tu correo" />
                </div>
                <div class="field">
                  <div class="field-label-row">
                    <label for="login-password">Contraseña</label>
                    <button class="link-button" type="button" (click)="recuperar()">¿La olvidaste?</button>
                  </div>
                  <input id="login-password" type="password" formControlName="password" autocomplete="current-password" placeholder="Tu contraseña" />
                </div>
                <button class="button button-primary button-full submit-button" [class.is-loading]="enviando()" type="submit" [disabled]="loginForm.invalid || enviando()">
                  <span>{{ enviando() ? 'Ingresando…' : 'Ingresar a mi cuenta' }}</span><i aria-hidden="true">↗</i>
                </button>
              </form>
            </div>
          } @else {
            <div id="panel-signup" class="dialog-panel is-active" role="tabpanel" aria-labelledby="tab-signup">
              <form [formGroup]="signupForm" (ngSubmit)="enviarSignup()">
                <div class="field">
                  <label for="signup-nombre">Nombre</label>
                  <input id="signup-nombre" formControlName="nombre" autocomplete="given-name" placeholder="Tu nombre" />
                </div>
                <div class="field">
                  <label for="signup-apellido">Apellido</label>
                  <input id="signup-apellido" formControlName="apellido" autocomplete="family-name" placeholder="Tu apellido" />
                </div>
                <div class="field">
                  <label for="signup-dni">DNI</label>
                  <input id="signup-dni" formControlName="dni" inputmode="numeric" autocomplete="off" placeholder="Sin puntos" />
                </div>
                <div class="field">
                  <label for="signup-telefono">Teléfono</label>
                  <input id="signup-telefono" formControlName="telefono" inputmode="tel" autocomplete="tel" placeholder="Tu teléfono" />
                </div>
                <div class="field">
                  <label for="signup-nacimiento">Fecha de nacimiento</label>
                  <input id="signup-nacimiento" type="date" formControlName="fechaNacimiento" [max]="hoy" />
                </div>
                <div class="field">
                  <label for="signup-email">Email</label>
                  <input id="signup-email" type="email" formControlName="email" autocomplete="email" placeholder="nombre&#64;email.com" />
                </div>
                <div class="field">
                  <label for="signup-password">Contraseña</label>
                  <input id="signup-password" type="password" formControlName="password" autocomplete="new-password" placeholder="Al menos 6 caracteres" />
                </div>
                <div class="field">
                  <label for="signup-repetir">Repetir contraseña</label>
                  <input id="signup-repetir" type="password" formControlName="repetirPassword" autocomplete="new-password" placeholder="Repetí tu contraseña" />
                </div>
                <button class="button button-primary button-full submit-button" [class.is-loading]="enviando()" type="submit" [disabled]="signupForm.invalid || enviando()">
                  <span>{{ enviando() ? 'Creando cuenta…' : 'Crear mi cuenta' }}</span><i aria-hidden="true">↗</i>
                </button>
              </form>
            </div>
          }

          <p class="prototype-note">¿No te llegó el código o no podés entrar? Contactar soporte.</p>
        </div>
      </div>
    </dialog>
  `,
})
export class AccessDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  readonly hoy = new Date().toISOString().slice(0, 10);
  readonly tab = signal<'login' | 'signup'>('login');
  readonly enviando = signal(false);
  readonly error = signal('');

  private focoPrevio: HTMLElement | null = null;

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  readonly signupForm = this.fb.nonNullable.group(
    {
      nombre: ['', Validators.required],
      apellido: ['', Validators.required],
      dni: ['', [Validators.required, Validators.pattern(/^\d{7,9}$/)]],
      telefono: ['', [Validators.required, Validators.minLength(6)]],
      fechaNacimiento: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      repetirPassword: ['', Validators.required],
    },
    { validators: passwordsCoinciden },
  );

  /** Abre el modal en la pestaña indicada, guardando el foco actual para devolverlo al cerrar. */
  abrir(tab: 'login' | 'signup' = 'login'): void {
    this.tab.set(tab);
    this.error.set('');
    this.focoPrevio = document.activeElement as HTMLElement | null;
    this.dlg().nativeElement.showModal();
  }

  cerrar(): void {
    this.dlg().nativeElement.close();
  }

  /** Flechas/Home/End para moverse entre pestañas, como espera un lector de pantalla en un tablist. */
  alMoverTab(evento: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const nueva: 'login' | 'signup' =
      evento.key === 'Home' ? 'login' : evento.key === 'End' ? 'signup' : this.tab() === 'login' ? 'signup' : 'login';
    this.tab.set(nueva);
    queueMicrotask(() => document.getElementById(`tab-${nueva}`)?.focus());
  }

  /** Dispara tanto al cerrar con el botón como con Escape (evento nativo del <dialog>). */
  alCerrar(): void {
    this.focoPrevio?.focus();
  }

  async enviarLogin(): Promise<void> {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');

    try {
      const { email, password } = this.loginForm.getRawValue();
      const ficha = await this.auth.ingresar(email, password);
      this.cerrar();
      await this.router.navigateByUrl(ficha?.role === 'admin' ? '/admin' : '/socio');
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }

  async enviarSignup(): Promise<void> {
    this.signupForm.markAllAsTouched();
    if (this.signupForm.invalid || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');

    try {
      const { repetirPassword, ...datos } = this.signupForm.getRawValue();
      await this.auth.registrar(datos);
      this.cerrar();
      await this.router.navigate(['/verificar']);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }

  async recuperar(): Promise<void> {
    const email = this.loginForm.getRawValue().email;
    if (!email) {
      this.error.set('Escribí tu correo y volvé a tocar el enlace.');
      return;
    }
    this.error.set('');
    try {
      await this.auth.recuperarPassword(email);
      this.error.set(`Te enviamos un correo a ${email} para que cambies tu contraseña.`);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    }
  }
}
