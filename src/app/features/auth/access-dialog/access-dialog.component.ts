import { Component, ElementRef, HostListener, effect, inject, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  AsyncValidatorFn,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, map, of, switchMap, timer } from 'rxjs';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { dominioDeCorreoValidator, telefonoArgentinoValidator } from '../../../core/utils/validators';
import { SelectorFechaComponent } from '../../../shared/components/selector-fecha/selector-fecha.component';
import { AccessDialogService } from './access-dialog.service';

/** Las contraseñas tienen que coincidir. Se valida a nivel del grupo, no del campo. */
function passwordsCoinciden(grupo: AbstractControl) {
  const password = grupo.get('password')?.value;
  const repetir = grupo.get('repetirPassword')?.value;
  return password && repetir && password !== repetir ? { noCoinciden: true } : null;
}

/**
 * Al menos 6 caracteres, con 1 mayúscula y 1 número — la misma regla que se configuró como
 * política de contraseñas del proyecto en Firebase Auth (así que aunque este validador se
 * saltee, `createUserWithEmailAndPassword` la rechaza igual con
 * `auth/password-does-not-meet-requirements`). Repetida acá para dar el error al toque, sin
 * esperar el viaje de ida y vuelta al servidor.
 */
const PATRON_PASSWORD = /^(?=.*[A-Z])(?=.*\d).{6,}$/;

/**
 * Chequea contra la Cloud Function si el DNI ya está registrado.
 *
 * Se dispara solo cuando el campo ya pasó sus validaciones sincrónicas (formato), para no
 * gastar una llamada con un DNI a medio escribir.
 */
function dniDisponibleValidator(users: UserService): AsyncValidatorFn {
  return (control: AbstractControl) => {
    if (control.pristine || !control.value || Validators.pattern(/^\d{7,9}$/)(control)) {
      return of(null);
    }
    return timer(300).pipe(
      switchMap(() => users.chequearDisponibilidad({ dni: control.value })),
      map((r): ValidationErrors | null => (r.dniDisponible === false ? { dniTomado: true } : null)),
      catchError(() => of(null)),
    );
  };
}

function emailDisponibleValidator(users: UserService): AsyncValidatorFn {
  return (control: AbstractControl) => {
    if (control.pristine || !control.value || Validators.email(control)) {
      return of(null);
    }
    return timer(300).pipe(
      switchMap(() => users.chequearDisponibilidad({ email: control.value })),
      map((r): ValidationErrors | null => (r.emailDisponible === false ? { emailTomado: true } : null)),
      catchError(() => of(null)),
    );
  };
}

/**
 * Modal de acceso/registro — la única puerta de entrada para iniciar sesión o crear una
 * cuenta. Vive montado una sola vez en App (no acá adentro de esta misma clase, sino en el
 * template raíz), así que cualquier parte de la app lo puede abrir a través de
 * AccessDialogService: los botones de la landing, los links del navbar genérico
 * (/verificar, /soporte), o un guard que te frena en una ruta protegida sin sesión.
 *
 * Fondo + tarjeta con dos <div> planos, controlados por un signal (`abierto`), en vez del
 * <dialog> nativo con showModal(): en producción, en Safari y en Chrome reales (desktop y
 * mobile — probado en vivo, reportado por la clienta con capturas), el <dialog> abría —
 * ::backdrop desenfocaba la página, hasta el navegador ofrecía autocompletar usuario y
 * contraseña — pero el contenido nunca se pintaba. Se probaron dos causas distintas
 * (animación en el propio <dialog>, después movida a un hijo, después sacada del todo) y
 * ninguna lo resolvió, sin poder reproducir el fallo en ningún entorno de prueba propio
 * para seguir iterando. En vez de seguir apostando a qué particularidad exacta del
 * <dialog>/top-layer nativo lo rompe en esos navegadores, se saca esa pieza entera: dos
 * <div> con position:fixed son CSS de toda la vida, sin ninguna feature nueva de la que
 * depender. Se pierde el foco atrapado gratis que daba showModal() — WdArrowLeft/Right/
 * Home/End entre tabs seguía andando igual, y se agrega un trap básico de Tab acá abajo.
 */
@Component({
  selector: 'app-access-dialog',
  imports: [ReactiveFormsModule, SelectorFechaComponent],
  styleUrl: './access-dialog.component.scss',
  template: `
    @if (abierto()) {
      <div class="access-dialog-backdrop" (click)="cerrar()">
        <div
          #caja
          class="access-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-title"
          (click)="$event.stopPropagation()"
          (keydown)="alTabular($event)"
        >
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
                <button #primerFoco class="dialog-close" type="button" aria-label="Cerrar ventana de acceso" (click)="cerrar()">×</button>
              </div>

              <div class="dialog-tabs" role="tablist" aria-label="Elegir acceso o registro" (keydown)="alMoverTab($event)">
                <button
                  id="tab-login"
                  role="tab"
                  type="button"
                  [attr.aria-selected]="tab() === 'login'"
                  aria-controls="panel-login"
                  [tabIndex]="tab() === 'login' ? 0 : -1"
                  (click)="cambiarTab('login')"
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
                  (click)="cambiarTab('signup')"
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
                      <input id="signup-dni" formControlName="dni" inputmode="numeric" autocomplete="off" placeholder="30123456" [attr.aria-invalid]="dniInvalido()" aria-describedby="signup-dni-error" />
                      @if (signupForm.controls.dni.pending) {
                        <span id="signup-dni-error" class="field-help">Comprobando…</span>
                      } @else if (signupForm.controls.dni.hasError('dniTomado') && signupForm.controls.dni.touched) {
                        <span id="signup-dni-error" class="field-error">Ese DNI ya está registrado en el club.</span>
                      }
                    </div>
                    <div class="field">
                      <label for="signup-telefono">Teléfono</label>
                      <input
                        id="signup-telefono"
                        formControlName="telefono"
                        inputmode="tel"
                        autocomplete="tel"
                        placeholder="3815551234"
                        [attr.aria-invalid]="telefonoInvalido()"
                        aria-describedby="signup-telefono-error"
                      />
                      @if (signupForm.controls.telefono.hasError('required') && signupForm.controls.telefono.touched) {
                        <span id="signup-telefono-error" class="field-error">Ingresá tu teléfono.</span>
                      } @else if (telefonoInvalido()) {
                        <span id="signup-telefono-error" class="field-error">Ese teléfono no parece válido. Revisá el código de área y que no tenga letras.</span>
                      }
                    </div>
                    <div class="field">
                      <label>Fecha de nacimiento</label>
                      <app-selector-fecha formControlName="fechaNacimiento" />
                    </div>
                    <div class="field">
                      <label for="signup-email">Email</label>
                      <input id="signup-email" type="email" formControlName="email" autocomplete="email" placeholder="nombre&#64;email.com" [attr.aria-invalid]="emailInvalido()" aria-describedby="signup-email-error" />
                      @if (signupForm.controls.email.pending) {
                        <span id="signup-email-error" class="field-help">Comprobando…</span>
                      } @else if (signupForm.controls.email.hasError('emailTomado') && signupForm.controls.email.touched) {
                        <span id="signup-email-error" class="field-error">Ese correo ya tiene una cuenta en el club.</span>
                      } @else if (signupForm.controls.email.hasError('dominioSospechoso') && signupForm.controls.email.touched) {
                        <span id="signup-email-error" class="field-error">¿Quisiste decir {{ signupForm.controls.email.errors?.['dominioSospechoso'] }}?</span>
                      }
                    </div>
                    <div class="field">
                      <label for="signup-password">Contraseña</label>
                      <input id="signup-password" type="password" formControlName="password" autocomplete="new-password" placeholder="Al menos 6 caracteres" [attr.aria-invalid]="passwordInvalida()" aria-describedby="signup-password-help" />
                      @if (passwordInvalida()) {
                        <span id="signup-password-help" class="field-error">Tiene que tener al menos 6 caracteres, con 1 mayúscula y 1 número.</span>
                      } @else {
                        <span id="signup-password-help" class="field-help">Al menos 6 caracteres, con 1 mayúscula y 1 número.</span>
                      }
                    </div>
                    <div class="field">
                      <label for="signup-repetir">Repetir contraseña</label>
                      <input
                        id="signup-repetir"
                        type="password"
                        formControlName="repetirPassword"
                        autocomplete="new-password"
                        placeholder="Repetí tu contraseña"
                        [attr.aria-invalid]="passwordsNoCoinciden()"
                        aria-describedby="signup-repetir-error"
                      />
                      @if (passwordsNoCoinciden()) {
                        <span id="signup-repetir-error" class="field-error">Las contraseñas no coinciden.</span>
                      }
                    </div>
                    <button class="button button-primary button-full submit-button" [class.is-loading]="enviando()" type="submit" [disabled]="signupForm.invalid || signupForm.pending || enviando()">
                      <span>{{ enviando() ? 'Creando cuenta…' : 'Crear mi cuenta' }}</span><i aria-hidden="true">↗</i>
                    </button>
                  </form>
                </div>
              }

              <p class="prototype-note">¿No te llegó el código o no podés entrar? Contactar soporte.</p>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class AccessDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly router = inject(Router);
  private readonly servicio = inject(AccessDialogService);
  private readonly alerts = inject(AlertService);
  private readonly caja = viewChild<ElementRef<HTMLElement>>('caja');
  private readonly primerFoco = viewChild<ElementRef<HTMLElement>>('primerFoco');

  readonly abierto = signal(false);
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
      dni: [
        '',
        {
          validators: [Validators.required, Validators.pattern(/^\d{7,9}$/)],
          asyncValidators: [dniDisponibleValidator(this.users)],
        },
      ],
      telefono: ['', [Validators.required, telefonoArgentinoValidator()]],
      fechaNacimiento: ['', Validators.required],
      email: [
        '',
        {
          validators: [Validators.required, Validators.email, dominioDeCorreoValidator()],
          asyncValidators: [emailDisponibleValidator(this.users)],
        },
      ],
      password: ['', [Validators.required, Validators.pattern(PATRON_PASSWORD)]],
      repetirPassword: ['', Validators.required],
    },
    { validators: passwordsCoinciden },
  );

  constructor() {
    // Reacciona a cualquier pedido de abrir el modal desde afuera (guards, navbar
    // genérico, etc.) — el modal no tiene que estar en la misma página que lo pide.
    effect(() => {
      const pedido = this.servicio.pedido();
      if (pedido) this.abrir(pedido.tab);
    });

    // Ni bien el signal pone el modal en el DOM, el botón de cerrar todavía no existe
    // (el @if recién lo va a crear) — afterRenderEffect corre después de que Angular
    // termina de pintar ese cambio, ahí sí el ElementRef ya apunta a algo real.
    effect(() => {
      if (this.abierto()) this.primerFoco()?.nativeElement.focus();
    });
  }

  /** Cambiar de pestaña no debería arrastrar el error de la anterior (ej. login fallido
   *  quedando visible arriba del formulario de registro). */
  cambiarTab(tab: 'login' | 'signup'): void {
    this.tab.set(tab);
    this.error.set('');
  }

  dniInvalido(): boolean {
    return this.signupForm.controls.dni.invalid && this.signupForm.controls.dni.touched;
  }

  telefonoInvalido(): boolean {
    return this.signupForm.controls.telefono.invalid && this.signupForm.controls.telefono.touched;
  }

  emailInvalido(): boolean {
    return this.signupForm.controls.email.invalid && this.signupForm.controls.email.touched;
  }

  passwordInvalida(): boolean {
    return this.signupForm.controls.password.invalid && this.signupForm.controls.password.touched;
  }

  /**
   * Sin gate de "touched" a propósito, a diferencia de dniInvalido/emailInvalido/
   * passwordInvalida: `passwordsCoinciden` (el validador a nivel del grupo, más arriba) ya
   * solo se activa cuando AMBOS campos tienen algo cargado y no coinciden — no hay forma de
   * que esto se dispare con el campo todavía vacío, así que no hace falta esperar a que
   * pierda el foco para avisar. El botón de "Crear mi cuenta" ya queda deshabilitado solo
   * (todo el `signupForm` queda inválido mientras este error esté puesto).
   */
  passwordsNoCoinciden(): boolean {
    return this.signupForm.hasError('noCoinciden');
  }

  /** Abre el modal en la pestaña indicada, guardando el foco actual para devolverlo al cerrar. */
  abrir(tab: 'login' | 'signup' = 'login'): void {
    this.tab.set(tab);
    if (this.abierto()) return; // ya estaba abierto: solo cambiar de pestaña alcanza.
    this.error.set('');
    this.focoPrevio = document.activeElement as HTMLElement | null;
    this.abierto.set(true);
    document.body.style.overflow = 'hidden';
  }

  cerrar(): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    document.body.style.overflow = '';
    this.focoPrevio?.focus();
    this.servicio.consumir();
  }

  @HostListener('document:keydown.escape')
  alEscape(): void {
    this.cerrar();
  }

  /** Flechas/Home/End para moverse entre pestañas, como espera un lector de pantalla en un tablist. */
  alMoverTab(evento: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const nueva: 'login' | 'signup' =
      evento.key === 'Home' ? 'login' : evento.key === 'End' ? 'signup' : this.tab() === 'login' ? 'signup' : 'login';
    this.cambiarTab(nueva);
    queueMicrotask(() => document.getElementById(`tab-${nueva}`)?.focus());
  }

  /** Trap de foco básico: sin <dialog>/showModal() no viene gratis. Ciclar Tab/Shift+Tab
   *  entre el primer y el último elemento enfocable de la tarjeta. */
  alTabular(evento: Event): void {
    if (!(evento instanceof KeyboardEvent) || evento.key !== 'Tab') return;
    const contenedor = this.caja()?.nativeElement;
    if (!contenedor) return;
    const enfocables = contenedor.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    );
    if (enfocables.length === 0) return;
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (evento.shiftKey && document.activeElement === primero) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primero.focus();
    }
  }

  async enviarLogin(): Promise<void> {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');

    try {
      const { email, password } = this.loginForm.getRawValue();
      const ficha = await this.auth.ingresar(email, password);
      const volverA = this.servicio.pedido()?.volverA;
      this.loginForm.reset();
      this.cerrar();
      await this.router.navigateByUrl(volverA ?? (ficha?.role === 'admin' ? '/admin' : '/socio'));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }

  async enviarSignup(): Promise<void> {
    this.signupForm.markAllAsTouched();
    if (this.signupForm.invalid || this.signupForm.pending || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');

    try {
      const { repetirPassword, ...datos } = this.signupForm.getRawValue();
      await this.auth.registrar(datos);
      this.signupForm.reset();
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
      // AlertService, no this.error: es una confirmación de que salió bien, no un error —
      // mostrarla en el cartel rojo de acá arriba (role="alert") le hacía pensar al socio
      // que algo había fallado justo cuando el pedido de recuperación funcionó.
      this.alerts.ok(`Te enviamos un correo a ${email} para que cambies tu contraseña.`);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    }
  }
}
