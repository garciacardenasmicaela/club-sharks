import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { aplicarTemaBody } from '../../../core/utils/tema-body';

/**
 * Pantalla de verificación de identidad.
 *
 * El socio recibe un código de 6 dígitos por correo (enviado por la Cloud Function
 * `enviarCodigoVerificacion` vía Resend) y lo carga acá.
 */
@Component({
  selector: 'app-verificar',
  imports: [FormsModule, RouterLink],
  styleUrl: './verificar.component.scss',
  template: `
    <section class="page angosta">
      <h1>Verificá tu correo</h1>
      <p class="lead">
        Te enviamos un código de 6 dígitos a <strong>{{ auth.appUser()?.email }}</strong
        >. Cargalo acá para confirmar tu cuenta.
      </p>

      <div class="card">
        @if (error()) {
          <p class="alert error" role="alert">{{ error() }}</p>
        }
        @if (aviso()) {
          <p class="alert ok" role="status" aria-live="polite">{{ aviso() }}</p>
        }

        @if (auth.estaVerificado()) {
          <p class="alert ok" role="status">Tu cuenta ya está verificada.</p>
          <button class="btn" type="button" (click)="irAlPanel()">Ir a mi panel</button>
        } @else {
          <form (ngSubmit)="verificar()">
            <div class="field">
              <label for="codigo">Código de 6 dígitos</label>
              <input
                id="codigo"
                name="codigo"
                inputmode="numeric"
                maxlength="6"
                autocomplete="one-time-code"
                [(ngModel)]="codigo"
                (blur)="codigoTocado.set(true)"
              />
              @if (codigoTocado() && codigo().length > 0 && codigo().length !== 6) {
                <span class="error">El código tiene que tener 6 dígitos.</span>
              }
            </div>
            <div class="row">
              <button class="btn" type="submit" [disabled]="ocupado() || codigo().length !== 6">
                @if (verificando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ verificando() ? 'Verificando…' : 'Verificar' }}
              </button>
              <button class="btn ghost" type="button" [disabled]="ocupado()" (click)="reenviar()">
                @if (reenviando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ reenviando() ? 'Reenviando…' : 'Reenviar código' }}
              </button>
            </div>
          </form>
          <p class="muted revisar-spam">
            Si no te llegó, revisá la carpeta de correo no deseado.
            ¿Seguís sin recibirlo? <a routerLink="/soporte">Contactar soporte</a>.
          </p>
        }
      </div>
    </section>
  `,
})
export class VerificarComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly verificando = signal(false);
  readonly reenviando = signal(false);
  readonly ocupado = computed(() => this.verificando() || this.reenviando());
  readonly error = signal('');
  readonly aviso = signal('');
  readonly codigo = signal('');
  readonly codigoTocado = signal(false);

  constructor() {
    aplicarTemaBody('tema-auth');
  }

  async verificar(): Promise<void> {
    if (this.codigo().length !== 6 || this.ocupado()) return;

    this.verificando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      await this.auth.verificarCodigo(this.codigo());
      await this.router.navigate(['/socio']);
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.verificando.set(false);
    }
  }

  async reenviar(): Promise<void> {
    if (this.ocupado()) return;

    this.reenviando.set(true);
    this.error.set('');
    this.aviso.set('');

    try {
      await this.auth.reenviarVerificacion();
      this.aviso.set('Listo, te reenviamos el código de verificación.');
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.reenviando.set(false);
    }
  }

  irAlPanel(): void {
    this.router.navigate(['/socio']);
  }
}
