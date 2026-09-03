import { Component, ElementRef, HostListener, effect, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertService } from '../../../core/services/alert.service';

/**
 * Montado una sola vez en la raíz (app.html), como AccessDialogComponent — así cualquier
 * pantalla lo dispara con AlertService.ok(...)/error(...) sin tener que traer su propia
 * copia. Dos <div> con position:fixed, no <dialog> nativo: la misma decisión que ya se
 * tomó para el modal de acceso, por el mismo motivo (ver el comentario largo en
 * access-dialog.component.ts) — nada de depender de una feature de navegador que ya
 * mostró fallar en producción.
 */
@Component({
  selector: 'app-alert',
  imports: [RouterLink],
  styleUrl: './alert.component.scss',
  template: `
    @if (pedido(); as p) {
      <div class="app-alert-backdrop" (click)="cerrar()">
        <div #caja class="app-alert-box" role="alertdialog" aria-modal="true" (click)="$event.stopPropagation()">
          <div class="app-alert-icon" [class.is-error]="p.tipo === 'error'" aria-hidden="true">
            {{ p.tipo === 'ok' ? '✓' : '!' }}
          </div>
          <p class="app-alert-mensaje">{{ p.mensaje }}</p>
          @if (p.sugerencia) {
            <p class="app-alert-sugerencia">{{ p.sugerencia }}</p>
          }
          <div class="app-alert-acciones">
            @if (p.tipo === 'error') {
              <a class="secondary-action" routerLink="/soporte" (click)="cerrar()">Contactar soporte</a>
            }
            <button #botonOk class="primary-action" type="button" (click)="cerrar()">OK</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class AlertComponent {
  private readonly servicio = inject(AlertService);
  private readonly botonOk = viewChild<ElementRef<HTMLElement>>('botonOk');
  readonly pedido = this.servicio.pedido;

  constructor() {
    effect(() => {
      if (this.pedido()) this.botonOk()?.nativeElement.focus();
    });
  }

  cerrar(): void {
    this.servicio.cerrar();
  }

  @HostListener('document:keydown.escape')
  alEscape(): void {
    this.cerrar();
  }
}
