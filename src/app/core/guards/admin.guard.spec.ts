import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { adminGuard } from './admin.guard';

function correr() {
  return TestBed.runInInjectionContext(() =>
    adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
}

describe('adminGuard', () => {
  let esAdmin: boolean;
  let estaLogueado: boolean;
  let createUrlTreeMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    esAdmin = false;
    estaLogueado = false;
    createUrlTreeMock = vi.fn((commands: unknown[]) => ({ commands }) as unknown as UrlTree);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            cargando: () => false,
            esAdmin: () => esAdmin,
            estaLogueado: () => estaLogueado,
          },
        },
        { provide: Router, useValue: { createUrlTree: createUrlTreeMock } },
      ],
    });
  });

  it('deja pasar a un administrador', async () => {
    esAdmin = true;
    await expect(correr()).resolves.toBe(true);
    expect(createUrlTreeMock).not.toHaveBeenCalled();
  });

  it('manda a un socio común de vuelta a su panel, no a /ingresar', async () => {
    esAdmin = false;
    estaLogueado = true;
    await correr();
    expect(createUrlTreeMock).toHaveBeenCalledWith(['/socio']);
  });

  it('manda a /ingresar si ni siquiera hay sesión', async () => {
    esAdmin = false;
    estaLogueado = false;
    await correr();
    expect(createUrlTreeMock).toHaveBeenCalledWith(['/ingresar']);
  });
});
