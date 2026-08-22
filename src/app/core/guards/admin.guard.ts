import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/** Exige rol de administrador. El socio común vuelve a su panel. */
export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await esperarSesion(auth);

  if (auth.esAdmin()) return true;
  return router.createUrlTree([auth.estaLogueado() ? '/socio' : '/ingresar']);
};
