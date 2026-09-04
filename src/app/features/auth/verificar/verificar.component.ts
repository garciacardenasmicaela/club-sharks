import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { aplicarTemaBody } from '../../../core/utils/tema-body';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';

/**
 * Pantalla de verificación de identidad.
 *
 * El socio recibe un código de 6 dígitos por correo (enviado por la Cloud Function
 * `enviarCodigoVerificacion` vía Resend) y lo carga acá.
 *
 * tema-portal, no tema-auth: esta pantalla no tiene shell propio (no vive dentro de
 * PortalShellComponent), así que arma su propio fondo claro y tarjeta centrada, pero con
 * los mismos tokens y clases (.surface-card, .field, .button) que ya usa el resto del
 * rediseño — no la piel vieja (.page/.card/.btn) que dejaba esta pantalla con otra
 * tipografía y sin el navbar/footer actuales.
 */
@Component({
  selector: 'app-verificar',
  imports: [FormsModule, RouterLink, InlineAlertComponent],
  template: `
    <main class="member-main member-shell verificar-shell">
      <div class="member-heading panel-heading">
        <div>
          <span class="member-eyebrow">Verificación de cuenta</span>
          <h1>Verificá tu correo</h1>
          <p>
            Te enviamos un código de 6 dígitos a <strong>{{ auth.appUser()?.email }}</strong
            >. Cargalo acá para confirmar tu cuenta.
          </p>
        </div>
      </div>

      <div class="surface-card verificar-card">
        @if (auth.estaVerificado()) {
          <app-inline-alert tipo="ok">Tu cuenta ya está verificada.</app-inline-alert>
          <button class="button button-primary button-full" type="button" (click)="irAlPanel()">Ir a mi panel</button>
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
            <div class="verificar-acciones">
              <button class="button button-primary" type="submit" [disabled]="ocupado() || codigo().length !== 6">
                @if (verificando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ verificando() ? 'Verificando…' : 'Verificar' }}
              </button>
              <button class="button button-ghost" type="button" [disabled]="ocupado()" (click)="reenviar()">
                @if (reenviando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ reenviando() ? 'Reenviando…' : 'Reenviar código' }}
              </button>
            </div>
          </form>
          <p class="muted verificar-nota">
            Si no te llegó, revisá la carpeta de correo no deseado.
            ¿Seguís sin recibirlo? <a routerLink="/soporte">Contactar soporte</a>.
          </p>
        }
      </div>
    </main>
  `,
  styles: [
    `
      .verificar-shell {
        max-width: 32rem;
      }
      .verificar-card {
        margin-top: 1.75rem;
      }
      .verificar-acciones {
        align-items: center;
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-top: 0.4rem;
      }
      .verificar-nota {
        font-size: 0.82rem;
        margin-top: 1.25rem;
      }
    `,
  ],
})
export class VerificarComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertService);

  readonly verificando = signal(false);
  readonly reenviando = signal(false);
  readonly ocupado = computed(() => this.verificando() || this.reenviando());
  readonly codigo = signal('');
  readonly codigoTocado = signal(false);

  constructor() {
    aplicarTemaBody('tema-portal');
  }

  async verificar(): Promise<void> {
    if (this.codigo().length !== 6 || this.ocupado()) return;

    this.verificando.set(true);

    try {
      await this.auth.verificarCodigo(this.codigo());
      await this.router.navigate(['/socio']);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Si el código sigue sin funcionar, pedí uno nuevo con "Reenviar código".');
    } finally {
      this.verificando.set(false);
    }
  }

  async reenviar(): Promise<void> {
    if (this.ocupado()) return;

    this.reenviando.set(true);

    try {
      await this.auth.reenviarVerificacion();
      this.alerts.ok('Listo, te reenviamos el código de verificación.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Probá de nuevo en unos minutos.');
    } finally {
      this.reenviando.set(false);
    }
  }

  irAlPanel(): void {
    this.router.navigate(['/socio']);
  }
}
