import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AccessDialogService } from '../../features/auth/access-dialog/access-dialog.service';
import { AuthService } from '../services/auth.service';
import { superAdminGuard } from './super-admin.guard';

function correr(url = '/admin/admins') {
  const estadoFalso = { url } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => superAdminGuard({} as ActivatedRouteSnapshot, estadoFalso));
}

describe('superAdminGuard', () => {
  let esSuperAdmin: boolean;
  let esAdmin: boolean;
  let estaLogueado: boolean;
  let createUrlTreeMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    esSuperAdmin = false;
    esAdmin = false;
    estaLogueado = false;
    createUrlTreeMock = vi.fn((commands: unknown[]) => ({ commands }) as unknown as UrlTree);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            cargando: () => false,
            esSuperAdmin: () => esSuperAdmin,
            esAdmin: () => esAdmin,
            estaLogueado: () => estaLogueado,
          },
        },
        { provide: Router, useValue: { createUrlTree: createUrlTreeMock } },
      ],
    });
  });

  it('deja pasar al admin de admins', async () => {
    esSuperAdmin = true;
    await expect(correr()).resolves.toBe(true);
    expect(createUrlTreeMock).not.toHaveBeenCalled();
  });

  it('manda a un admin común de vuelta a Operaciones, no a Socio ni al modal de acceso', async () => {
    esSuperAdmin = false;
    esAdmin = true;
    estaLogueado = true;
    await correr();
    expect(createUrlTreeMock).toHaveBeenCalledWith(['/admin/operaciones']);
  });

  it('manda a un socio común de vuelta a su panel', async () => {
    esSuperAdmin = false;
    esAdmin = false;
    estaLogueado = true;
    await correr();
    expect(createUrlTreeMock).toHaveBeenCalledWith(['/socio']);
  });

  it('sin sesión, manda al inicio y abre el modal de acceso', async () => {
    await correr('/admin/admins');

    expect(createUrlTreeMock).toHaveBeenCalledWith(['/']);

    const accessDialog = TestBed.inject(AccessDialogService);
    expect(accessDialog.pedido()).toEqual({ tab: 'login', volverA: '/admin/admins' });
  });
});
