import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccessDialogService } from '../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/** Exige sesión iniciada. Sin ella, manda al inicio y abre el modal de acceso. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  // inject() acá arriba, no después del await: la función pasa a ser asincrónica en ese
  // punto y ya perdió el contexto de inyección.
  const accessDialog = inject(AccessDialogService);

  await esperarSesion(auth);

  if (auth.estaLogueado()) return true;
  accessDialog.abrir('login', state.url);
  return router.createUrlTree(['/']);
};
