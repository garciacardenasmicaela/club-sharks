import { Injectable, signal } from '@angular/core';

export type TabAcceso = 'login' | 'signup';

export interface PedidoAcceso {
  tab: TabAcceso;
  /** A dónde volver después de un login exitoso, si no es el destino por rol de siempre. */
  volverA: string | null;
}

/**
 * El modal de acceso vive montado una sola vez en App (no en cada página), para que
 * cualquier parte de la app pueda abrirlo sin necesitar una instancia de HomeComponent —
 * el navbar genérico de /verificar y /soporte, o un guard que te frena en una ruta
 * protegida sin sesión.
 */
@Injectable({ providedIn: 'root' })
export class AccessDialogService {
  private readonly _pedido = signal<PedidoAcceso | null>(null);
  readonly pedido = this._pedido.asReadonly();

  abrir(tab: TabAcceso = 'login', volverA: string | null = null): void {
    this._pedido.set({ tab, volverA });
  }

  consumir(): void {
    this._pedido.set(null);
  }
}
