import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  /**
   * Todo se renderiza en el cliente: las pantallas dependen de la sesión de Firebase Auth,
   * que solo existe en el navegador. Prerenderizarlas devolvería siempre el estado de
   * "sin sesión".
   */
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
