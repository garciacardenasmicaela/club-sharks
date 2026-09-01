import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AccessDialogService } from '../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../services/auth.service';
import { authGuard } from './auth.guard';

function correr(url: string) {
  const routeFalsa = {} as ActivatedRouteSnapshot;
  const estadoFalso = { url } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => authGuard(routeFalsa, estadoFalso));
}

describe('authGuard', () => {
  let estaLogueado: boolean;
  let createUrlTreeMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    estaLogueado = false;
    createUrlTreeMock = vi.fn((commands: unknown[], extras?: unknown) => ({ commands, extras }) as unknown as UrlTree);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            cargando: () => false,
            estaLogueado: () => estaLogueado,
          },
        },
        { provide: Router, useValue: { createUrlTree: createUrlTreeMock } },
      ],
    });
  });

  it('deja pasar si hay sesión iniciada', async () => {
    estaLogueado = true;
    await expect(correr('/socio/premios')).resolves.toBe(true);
    expect(createUrlTreeMock).not.toHaveBeenCalled();
  });

  it('sin sesión, manda al inicio y abre el modal de acceso guardando a dónde quería ir', async () => {
    estaLogueado = false;
    await correr('/socio/premios');

    expect(createUrlTreeMock).toHaveBeenCalledWith(['/']);

    const accessDialog = TestBed.inject(AccessDialogService);
    expect(accessDialog.pedido()).toEqual({ tab: 'login', volverA: '/socio/premios' });
  });
});
