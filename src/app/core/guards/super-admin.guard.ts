import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccessDialogService } from '../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/**
 * Exige ser el "admin de admins" (superAdmin). Un admin común vuelve a Operaciones — la
 * sección Admin no existe para él, ni por URL directa; el socio común y sin sesión siguen
 * el mismo camino que `adminGuard`.
 */
export const superAdminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const accessDialog = inject(AccessDialogService);

  await esperarSesion(auth);

  if (auth.esSuperAdmin()) return true;
  if (auth.esAdmin()) return router.createUrlTree(['/admin/operaciones']);
  if (auth.estaLogueado()) return router.createUrlTree(['/socio']);

  accessDialog.abrir('login', state.url);
  return router.createUrlTree(['/']);
};
