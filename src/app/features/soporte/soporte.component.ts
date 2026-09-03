import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertService } from '../../core/services/alert.service';
import { AuthService } from '../../core/services/auth.service';
import { SoporteService } from '../../core/services/soporte.service';
import { mensajeDeError } from '../../core/utils/firebase-errors';
import { aplicarTemaBody } from '../../core/utils/tema-body';

/**
 * Soporte técnico: un solo formulario que sirve tanto para el socio logueado (autocompleta
 * su nombre y correo) como para quien no puede entrar a su cuenta y llega desde el login o
 * la pantalla de verificación. El correo del club nunca se muestra acá — todo pasa por la
 * Cloud Function `enviarSoporte`.
 *
 * tema-portal, no tema-auth: mismo motivo que verificar.component.ts — sin shell propio,
 * pero con los tokens/clases reales del rediseño en vez de la piel vieja.
 */
@Component({
  selector: 'app-soporte',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="member-main member-shell soporte-shell">
      <div class="member-heading panel-heading">
        <div>
          <span class="member-eyebrow">Canal directo de asistencia</span>
          <h1>Soporte técnico</h1>
          <p>
            Para problemas con la web o tu cuenta: no te llegó el código, no podés ingresar, algo
            no funciona como debería. Te contestamos por correo.
          </p>
        </div>
      </div>

      <div class="surface-card soporte-card">
        @if (enviado()) {
          <p class="soporte-enviado">
            Recibimos tu mensaje. Te vamos a responder a
            {{ auth.estaLogueado() ? 'tu correo' : correoEnviado() }} a la brevedad.
          </p>
          <a class="button button-ghost" routerLink="/">Volver al inicio</a>
        } @else {
          <form [formGroup]="form" (ngSubmit)="enviar()">
            @if (!auth.estaLogueado()) {
              <div class="field">
                <label for="nombre">Tu nombre</label>
                <input id="nombre" formControlName="nombre" autocomplete="name" />
              </div>
              <div class="field">
                <label for="email">Tu correo</label>
                <input id="email" type="email" formControlName="email" autocomplete="email" />
                @if (invalido('email')) {
                  <span class="error">Ingresá un correo válido para poder responderte.</span>
                }
              </div>
            }

            <div class="field">
              <label for="asunto">Asunto</label>
              <input id="asunto" formControlName="asunto" maxlength="150" placeholder="No me llegó el código de verificación" />
              @if (invalido('asunto')) {
                <span class="error">Contanos brevemente el problema.</span>
              }
            </div>

            <div class="field">
              <label for="cuerpo">Contanos qué pasó</label>
              <textarea id="cuerpo" formControlName="cuerpo" rows="6" maxlength="4000"></textarea>
              @if (invalido('cuerpo')) {
                <span class="error">Escribí el detalle del problema.</span>
              }
            </div>

            <button class="button button-primary" type="submit" [disabled]="form.invalid || enviando()">
              @if (enviando()) {
                <span class="spinner" aria-hidden="true"></span>
              }
              {{ enviando() ? 'Enviando…' : 'Enviar mensaje' }}
            </button>
          </form>
        }
      </div>
    </main>
  `,
  styles: [
    `
      .soporte-shell {
        max-width: 34rem;
      }
      .soporte-card {
        margin-top: 1.75rem;
      }
      .soporte-enviado {
        margin: 0 0 1rem;
      }
    `,
  ],
})
export class SoporteComponent {
  private readonly fb = inject(FormBuilder);
  private readonly soporte = inject(SoporteService);
  private readonly alerts = inject(AlertService);
  readonly auth = inject(AuthService);

  readonly enviando = signal(false);
  readonly enviado = signal(false);
  readonly correoEnviado = signal('');

  constructor() {
    aplicarTemaBody('tema-portal');
  }

  readonly form = this.fb.nonNullable.group({
    nombre: [''],
    email: ['', [Validators.email]],
    asunto: ['', Validators.required],
    cuerpo: ['', Validators.required],
  });

  invalido(campo: string): boolean {
    const control = this.form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    const logueado = this.auth.estaLogueado();
    const { email } = this.form.getRawValue();
    if (!logueado && !email) {
      this.form.get('email')?.setErrors({ required: true });
    }
    if (this.form.invalid || this.enviando()) return;

    this.enviando.set(true);

    try {
      const { nombre, asunto, cuerpo } = this.form.getRawValue();
      await this.soporte.enviar({
        asunto,
        cuerpo,
        ...(logueado ? {} : { nombre, email }),
      });
      this.correoEnviado.set(email);
      this.enviado.set(true);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Probá de nuevo en unos minutos, o escribinos por Instagram mientras tanto.');
    } finally {
      this.enviando.set(false);
    }
  }
}
