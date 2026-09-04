import { Component, input } from '@angular/core';

export type TipoAvisoInline = 'error' | 'ok' | 'info';

/**
 * Banner pegado a la pantalla (no un modal): para un estado que persiste mientras dure —
 * típicamente "no se pudo cargar la lista inicial", o un aviso contextual fijo ("estos son
 * datos de ejemplo"). Es un patrón distinto de AlertService/AlertComponent, que es para el
 * resultado puntual de una acción (ok/error que se cierra a mano, con un botón) — acá no
 * hay nada que cerrar, el banner desaparece solo cuando cambia el estado que representa.
 *
 * Antes cada pantalla armaba este `<p class="alert ...">` a mano, y bastantes (casi todo
 * el lado admin: Socios, Premios, Comercios, Comunicación, Historial, Métricas,
 * Operaciones) se olvidaban del `role`, a diferencia del lado socio que sí lo traía — con
 * lector de pantalla, el mismo error de "no pudimos conectarnos" se anunciaba solo en un
 * socio y quedaba mudo en el admin. Central izarlo acá hace que sea imposible repetir ese
 * hueco: 'error' siempre lleva role="alert" (asertivo, interrumpe — apropiado para un
 * fallo), 'ok'/'info' llevan role="status" (informa sin interrumpir).
 */
@Component({
  selector: 'app-inline-alert',
  template: `
    <p
      class="alert"
      [class.error]="tipo() === 'error'"
      [class.ok]="tipo() === 'ok'"
      [class.info]="tipo() === 'info'"
      [attr.role]="tipo() === 'error' ? 'alert' : 'status'"
    >
      <ng-content />
    </p>
  `,
})
export class InlineAlertComponent {
  readonly tipo = input<TipoAvisoInline>('error');
}
