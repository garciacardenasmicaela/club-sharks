import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/** Exige sesión iniciada. Manda al inicio si no la hay. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await esperarSesion(auth);

  if (auth.estaLogueado()) return true;
  return router.createUrlTree(['/ingresar'], { queryParams: { volverA: state.url } });
};
