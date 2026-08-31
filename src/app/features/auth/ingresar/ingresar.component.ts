import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { aplicarTemaBody } from '../../../core/utils/tema-body';

@Component({
  selector: 'app-ingresar',
  imports: [ReactiveFormsModule, RouterLink],
  styleUrl: './ingresar.component.scss',
  template: `
    <section class="page angosta">
      <h1>Iniciar sesión</h1>
      <p class="lead">Entrá para ver tus puntos, tu nivel y tus cupones.</p>

      <form class="card" [formGroup]="form" (ngSubmit)="enviar()">
        @if (error()) {
          <p class="alert error" role="alert">{{ error() }}</p>
        }
        @if (aviso()) {
          <p class="alert ok" role="status" aria-live="polite">{{ aviso() }}</p>
        }

        <div class="field">
          <label for="email">Correo electrónico</label>
          <input id="email" type="email" formControlName="email" autocomplete="email" />
          @if (invalido('email')) {
            <span class="error">Ingresá un correo válido.</span>
          }
        </div>

        <div class="field">
          <label for="password">Contraseña</label>
          <input id="password" type="password" formControlName="password" autocomplete="current-password" />
          @if (invalido('password')) {
            <span class="error">Ingresá tu contraseña.</span>
          }
        </div>

        <div class="row">
          <button class="btn" type="submit" [disabled]="form.invalid || enviando()">
            @if (enviando()) {
              <span class="spinner" aria-hidden="true"></span>
            }
            {{ enviando() ? 'Entrando…' : 'Entrar' }}
          </button>
          <a class="muted" routerLink="/registro">Crear una cuenta</a>
          <button class="btn ghost sm" type="button" [disabled]="recuperando()" (click)="recuperar()">
            @if (recuperando()) {
              <span class="spinner" aria-hidden="true"></span>
            }
            Olvidé mi contraseña
          </button>
        </div>
      </form>

      <p class="muted ayuda">
        ¿No te llegó el código o no podés ingresar? <a routerLink="/soporte">Contactar soporte</a>
      </p>
    </section>
  `,
})
export class IngresarComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly enviando = signal(false);
  readonly recuperando = signal(false);
  readonly error = signal('');
  readonly aviso = signal('');

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  constructor() {
    aplicarTemaBody('tema-auth');
  }

  invalido(campo: string): boolean {
    const control = this.form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) return;

    this.enviando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      const { email, password } = this.form.getRawValue();
      const ficha = await this.auth.ingresar(email, password);

      // El admin entra por la misma puerta; el rol decide adónde cae.
      const destino =
        this.route.snapshot.queryParamMap.get('volverA') ??
        (ficha?.role === 'admin' ? '/admin' : '/socio');
      await this.router.navigateByUrl(destino);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.enviando.set(false);
    }
  }

  async recuperar(): Promise<void> {
    const email = this.form.getRawValue().email;
    if (!email) {
      this.error.set('Escribí tu correo y volvé a tocar el botón.');
      return;
    }
    if (this.recuperando()) return;

    this.recuperando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      await this.auth.recuperarPassword(email);
      this.aviso.set(`Te enviamos un correo a ${email} para que cambies tu contraseña.`);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.recuperando.set(false);
    }
  }
}
