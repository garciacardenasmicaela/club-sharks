import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  AsyncValidatorFn,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap, timer } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { aplicarTemaBody } from '../../../core/utils/tema-body';

/** Las contraseñas tienen que coincidir. Se valida a nivel del grupo, no del campo. */
function passwordsCoinciden(grupo: AbstractControl) {
  const password = grupo.get('password')?.value;
  const repetir = grupo.get('repetirPassword')?.value;
  return password && repetir && password !== repetir ? { noCoinciden: true } : null;
}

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

@Component({
  selector: 'app-registro',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './registro.component.scss',
  template: `
    <section class="page angosta">
      <h1>Sumate al Club Sharks</h1>
      <p class="lead">Creá tu cuenta y empezá a acumular puntos en tu próxima compra.</p>

      <form class="card" [formGroup]="form" (ngSubmit)="enviar()">
        @if (error()) {
          <p class="alert error" role="alert">{{ error() }}</p>
        }

        <div class="grid cols">
          <div class="field">
            <label for="nombre">Nombre</label>
            <input id="nombre" formControlName="nombre" autocomplete="given-name" />
            @if (invalido('nombre')) {
              <span class="error">Ingresá tu nombre.</span>
            }
          </div>

          <div class="field">
            <label for="apellido">Apellido</label>
            <input id="apellido" formControlName="apellido" autocomplete="family-name" />
            @if (invalido('apellido')) {
              <span class="error">Ingresá tu apellido.</span>
            }
          </div>

          <div class="field">
            <label for="dni">DNI</label>
            <input id="dni" formControlName="dni" inputmode="numeric" />
            @if (form.get('dni')?.pending) {
              <span class="muted">Comprobando…</span>
            } @else if (form.get('dni')?.hasError('dniTomado') && form.get('dni')?.touched) {
              <span class="error">Ese DNI ya está registrado en el club.</span>
            } @else if (invalido('dni')) {
              <span class="error">Ingresá tu DNI, solo números.</span>
            }
          </div>

          <div class="field">
            <label for="telefono">Teléfono</label>
            <input id="telefono" formControlName="telefono" inputmode="tel" autocomplete="tel" />
            @if (invalido('telefono')) {
              <span class="error">Ingresá un teléfono de contacto.</span>
            }
          </div>

          <div class="field">
            <label for="fechaNacimiento">Fecha de nacimiento</label>
            <input id="fechaNacimiento" type="date" formControlName="fechaNacimiento" [max]="hoy" />
            @if (invalido('fechaNacimiento')) {
              <span class="error">Ingresá tu fecha de nacimiento.</span>
            }
          </div>

          <div class="field">
            <label for="email">Correo electrónico</label>
            <input id="email" type="email" formControlName="email" autocomplete="email" />
            @if (form.get('email')?.pending) {
              <span class="muted">Comprobando…</span>
            } @else if (form.get('email')?.hasError('emailTomado') && form.get('email')?.touched) {
              <span class="error">Ese correo ya tiene una cuenta en el club.</span>
            } @else if (invalido('email')) {
              <span class="error">Ingresá un correo válido.</span>
            }
          </div>

          <div class="field">
            <label for="password">Contraseña</label>
            <input id="password" type="password" formControlName="password" autocomplete="new-password" />
            @if (invalido('password')) {
              <span class="error">Contraseña incompleta: usá al menos 6 caracteres.</span>
            }
          </div>

          <div class="field">
            <label for="repetirPassword">Repetir contraseña</label>
            <input id="repetirPassword" type="password" formControlName="repetirPassword" autocomplete="new-password" />
            @if (form.errors?.['noCoinciden'] && form.get('repetirPassword')?.touched) {
              <span class="error">Las contraseñas no coinciden.</span>
            } @else if (invalido('repetirPassword')) {
              <span class="error">Repetí la contraseña.</span>
            }
          </div>
        </div>

        <div class="row">
          <button class="btn" type="submit" [disabled]="form.invalid || form.pending || enviando()">
            @if (enviando()) {
              <span class="spinner" aria-hidden="true"></span>
            }
            {{ enviando() ? 'Creando cuenta…' : 'Crear mi cuenta' }}
          </button>
          <a class="muted" routerLink="/ingresar">Ya tengo cuenta</a>
        </div>
      </form>
    </section>
  `,
})
export class RegistroComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly router = inject(Router);

  readonly hoy = new Date().toISOString().slice(0, 10);
  readonly enviando = signal(false);
  readonly error = signal('');

  readonly form = this.fb.nonNullable.group(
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
      telefono: ['', [Validators.required, Validators.minLength(6)]],
      fechaNacimiento: ['', Validators.required],
      email: [
        '',
        {
          validators: [Validators.required, Validators.email],
          asyncValidators: [emailDisponibleValidator(this.users)],
        },
      ],
      password: ['', [Validators.required, Validators.minLength(6)]],
      repetirPassword: ['', Validators.required],
    },
    { validators: passwordsCoinciden },
  );

  constructor() {
    aplicarTemaBody('tema-auth');
  }

  invalido(campo: string): boolean {
    const control = this.form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.form.pending || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');

    try {
      const { repetirPassword, ...datos } = this.form.getRawValue();
      await this.auth.registrar(datos);
      await this.router.navigate(['/verificar']);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }
}
