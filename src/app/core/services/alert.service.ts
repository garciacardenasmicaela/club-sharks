import { Injectable, signal } from '@angular/core';

export type TipoAlerta = 'ok' | 'error';

export interface PedidoAlerta {
  tipo: TipoAlerta;
  mensaje: string;
  /** En 'error': qué hacer mientras tanto (ej. ajustar puntos a mano desde Socios) además
   *  de escribirle a soporte. En 'ok': una aclaración secundaria opcional (ej. dónde
   *  volver a ver el código de un cupón ya canjeado). */
  sugerencia?: string;
}

/**
 * Confirmación de "esto ya se hizo" para toda la app — un solo AlertComponent montado en
 * la raíz (como AccessDialogService/AccessDialogComponent) en vez de que cada pantalla
 * arme su propio cartelito de color. Reemplaza los `<p class="alert ok">`/`<p class="alert
 * error">` sueltos que quedaban pegados en la pantalla sin que el operador tuviera que
 * hacer nada para sacarlos de encima — ahora hay un solo lugar, con un botón "OK" real, y
 * en las fallas siempre ofrece el mismo camino (contactar soporte + qué hacer mientras
 * tanto), en vez de que cada pantalla redacte el suyo con más o menos suerte.
 */
@Injectable({ providedIn: 'root' })
export class AlertService {
  private readonly _pedido = signal<PedidoAlerta | null>(null);
  readonly pedido = this._pedido.asReadonly();

  /** Si hay un avisar() pendiente, se resuelve al reemplazarlo o cerrarlo — así nunca
   *  queda una promesa colgada esperando un cierre que ya no va a llegar. */
  private resolverPendiente: (() => void) | null = null;

  ok(mensaje: string, sugerencia?: string): void {
    this.limpiarResolver();
    this._pedido.set({ tipo: 'ok', mensaje, sugerencia });
  }

  error(mensaje: string, sugerencia?: string): void {
    this.limpiarResolver();
    this._pedido.set({ tipo: 'error', mensaje, sugerencia });
  }

  /**
   * Aviso informativo que hay que leer y cerrar antes de seguir — para aclarar algo previo
   * a una acción (ej. "esto modifica el total de puntos, no carga una compra") sin recurrir
   * a un window.alert() nativo que rompe con el resto de la UI. Se resuelve al cerrarse, sea
   * con el botón OK, clickeando afuera o con Escape.
   */
  avisar(mensaje: string, sugerencia?: string): Promise<void> {
    this.limpiarResolver();
    return new Promise((resolve) => {
      this.resolverPendiente = resolve;
      this._pedido.set({ tipo: 'ok', mensaje, sugerencia });
    });
  }

  cerrar(): void {
    this._pedido.set(null);
    this.limpiarResolver();
  }

  private limpiarResolver(): void {
    const resolver = this.resolverPendiente;
    this.resolverPendiente = null;
    resolver?.();
  }
}
