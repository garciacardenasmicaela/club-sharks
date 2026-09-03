import { Injectable, signal } from '@angular/core';

export type TipoAlerta = 'ok' | 'error' | 'confirmar';

export interface PedidoAlerta {
  tipo: TipoAlerta;
  mensaje: string;
  /** En 'error': qué hacer mientras tanto (ej. ajustar puntos a mano desde Socios) además
   *  de escribirle a soporte. En 'ok': una aclaración secundaria opcional (ej. dónde
   *  volver a ver el código de un cupón ya canjeado). En 'confirmar': por qué conviene
   *  pensarlo dos veces (ej. "esto no se puede deshacer"). */
  sugerencia?: string;
  /** Solo en 'confirmar': texto del botón que confirma la acción. Por defecto "Confirmar". */
  textoConfirmar?: string;
}

/**
 * Confirmación de "esto ya se hizo" (y, desde acá, también de "¿estás seguro?") para toda
 * la app — un solo AlertComponent montado en la raíz (como AccessDialogService/
 * AccessDialogComponent) en vez de que cada pantalla arme su propio cartelito de color.
 * Reemplaza los `<p class="alert ok">`/`<p class="alert error">` sueltos que quedaban
 * pegados en la pantalla sin que el operador tuviera que hacer nada para sacarlos de
 * encima — ahora hay un solo lugar, con un botón "OK" real, y en las fallas siempre ofrece
 * el mismo camino (contactar soporte + qué hacer mientras tanto), en vez de que cada
 * pantalla redacte el suyo con más o menos suerte.
 */
@Injectable({ providedIn: 'root' })
export class AlertService {
  private readonly _pedido = signal<PedidoAlerta | null>(null);
  readonly pedido = this._pedido.asReadonly();

  /** Si hay un avisar() pendiente, se resuelve al reemplazarlo o cerrarlo — así nunca
   *  queda una promesa colgada esperando un cierre que ya no va a llegar. */
  private resolverPendiente: (() => void) | null = null;
  /** Igual que resolverPendiente, pero para confirmar() — separado porque su promesa
   *  resuelve en un booleano, no en vacío. */
  private resolverConfirmacion: ((confirmado: boolean) => void) | null = null;

  ok(mensaje: string, sugerencia?: string): void {
    this.limpiarResolvers();
    this._pedido.set({ tipo: 'ok', mensaje, sugerencia });
  }

  error(mensaje: string, sugerencia?: string): void {
    this.limpiarResolvers();
    this._pedido.set({ tipo: 'error', mensaje, sugerencia });
  }

  /**
   * Aviso informativo que hay que leer y cerrar antes de seguir — para aclarar algo previo
   * a una acción (ej. "esto modifica el total de puntos, no carga una compra") sin recurrir
   * a un window.alert() nativo que rompe con el resto de la UI. Se resuelve al cerrarse, sea
   * con el botón OK, clickeando afuera o con Escape.
   */
  avisar(mensaje: string, sugerencia?: string): Promise<void> {
    this.limpiarResolvers();
    return new Promise((resolve) => {
      this.resolverPendiente = resolve;
      this._pedido.set({ tipo: 'ok', mensaje, sugerencia });
    });
  }

  /**
   * Reemplaza a window.confirm() para acciones irreversibles (borrar un socio, una compra,
   * etc.): mismo look que el resto de la app, sin depender de un diálogo nativo del
   * navegador. Ese diálogo nativo tiene un problema serio y sin ningún aviso visible:
   * Chrome (y otros) puede silenciarlo por completo después de que la misma página dispare
   * varios confirm()/prompt() seguidos — ofrece una casilla "Impedir que este sitio cree
   * más cuadros de diálogo", y una vez tildada, confirm() no vuelve a mostrar nada nunca
   * más en esa pestaña: devuelve `false` en el acto, como si el operador hubiera apretado
   * Cancelar. El botón que lo dispara queda "sin hacer nada" para siempre, sin ningún error
   * ni pista de qué pasó — es exactamente el bug que reportó la clienta con "Borrar".
   *
   * Se resuelve en `true` solo si se aprieta el botón de confirmar; cerrarlo de cualquier
   * otra forma (Cancelar, click afuera, Escape) resuelve `false` — nunca se confirma una
   * acción destructiva por accidente, ni el foco por default cae en ese botón (ver
   * alert.component.ts).
   */
  confirmar(mensaje: string, opciones: { textoConfirmar?: string; sugerencia?: string } = {}): Promise<boolean> {
    this.limpiarResolvers();
    return new Promise((resolve) => {
      this.resolverConfirmacion = resolve;
      this._pedido.set({
        tipo: 'confirmar',
        mensaje,
        sugerencia: opciones.sugerencia,
        textoConfirmar: opciones.textoConfirmar,
      });
    });
  }

  /** Cierra sin confirmar nada: el OK de un aviso normal, o el Cancelar/backdrop/Escape de
   *  una confirmación. */
  cerrar(): void {
    this._pedido.set(null);
    this.limpiarResolvers(false);
  }

  /** Solo la llama el botón que confirma la acción en un pedido tipo 'confirmar'. */
  confirmarSi(): void {
    this._pedido.set(null);
    this.limpiarResolvers(true);
  }

  private limpiarResolvers(confirmado = false): void {
    const resolverAviso = this.resolverPendiente;
    const resolverConfirmacion = this.resolverConfirmacion;
    this.resolverPendiente = null;
    this.resolverConfirmacion = null;
    resolverAviso?.();
    resolverConfirmacion?.(confirmado);
  }
}
