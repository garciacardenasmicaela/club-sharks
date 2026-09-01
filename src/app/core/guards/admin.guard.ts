import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccessDialogService } from '../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/** Exige rol de administrador. El socio común vuelve a su panel; sin sesión, al modal de acceso. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const accessDialog = inject(AccessDialogService);

  await esperarSesion(auth);

  if (auth.esAdmin()) return true;
  if (auth.estaLogueado()) return router.createUrlTree(['/socio']);

  accessDialog.abrir('login', state.url);
  return router.createUrlTree(['/']);
};
