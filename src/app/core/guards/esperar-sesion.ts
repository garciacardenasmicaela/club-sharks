import { AuthService } from '../services/auth.service';

/**
 * Espera a que Firebase resuelva si había una sesión guardada.
 *
 * Sin esto los guards corren antes de que `onAuthStateChanged` haya emitido y expulsan al
 * socio en cada recarga de página.
 */
export function esperarSesion(auth: AuthService): Promise<void> {
  if (!auth.cargando()) return Promise.resolve();

  return new Promise((resolve) => {
    const intervalo = setInterval(() => {
      if (!auth.cargando()) {
        clearInterval(intervalo);
        resolve();
      }
    }, 30);
  });
}
