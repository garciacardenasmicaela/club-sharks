import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AccessDialogService } from '../../../features/auth/access-dialog/access-dialog.service';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  let fixture: ComponentFixture<NavbarComponent>;
  let component: NavbarComponent;
  let estaLogueado: ReturnType<typeof vi.fn>;
  let esAdmin: ReturnType<typeof vi.fn>;
  let salirMock: ReturnType<typeof vi.fn>;
  let abrirMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    estaLogueado = vi.fn().mockReturnValue(false);
    esAdmin = vi.fn().mockReturnValue(false);
    salirMock = vi.fn().mockResolvedValue(undefined);
    abrirMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { estaLogueado, esAdmin, salir: salirMock },
        },
        { provide: AccessDialogService, useValue: { abrir: abrirMock } },
      ],
    });
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  describe('sin sesión iniciada', () => {
    beforeEach(() => crear());

    it('muestra los botones de Crear cuenta e Iniciar sesión, no el menú de socio', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Crear cuenta');
      expect(texto).toContain('Iniciar sesión');
      expect(texto).not.toContain('Dashboard');
      expect(texto).not.toContain('Salir');
    });

    it('clickear "Crear cuenta" abre el modal de acceso en la pestaña signup', () => {
      const botones: HTMLButtonElement[] = fixture.nativeElement.querySelectorAll('button');
      const crearCuenta = Array.from(botones).find((b) => b.textContent?.includes('Crear cuenta'));
      crearCuenta?.click();

      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Iniciar sesión" abre el modal de acceso en la pestaña login', () => {
      const botones: HTMLButtonElement[] = fixture.nativeElement.querySelectorAll('button');
      const iniciarSesion = Array.from(botones).find((b) => b.textContent?.includes('Iniciar sesión'));
      iniciarSesion?.click();

      expect(abrirMock).toHaveBeenCalledWith('login');
    });
  });

  describe('con sesión iniciada, socio sin rol admin', () => {
    beforeEach(() => {
      estaLogueado.mockReturnValue(true);
      esAdmin.mockReturnValue(false);
      crear();
    });

    it('muestra Dashboard y Salir, pero no el link de Administración', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Dashboard');
      expect(texto).toContain('Salir');
      expect(texto).not.toContain('Administración');
    });

    it('no muestra los botones de acceso', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).not.toContain('Crear cuenta');
      expect(texto).not.toContain('Iniciar sesión');
    });
  });

  describe('con sesión iniciada como admin', () => {
    beforeEach(() => {
      estaLogueado.mockReturnValue(true);
      esAdmin.mockReturnValue(true);
      crear();
    });

    it('muestra el link de Administración', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Administración');
    });
  });

  describe('salir', () => {
    it('cierra la sesión y navega a /', async () => {
      estaLogueado.mockReturnValue(true);
      crear();
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      await component.salir();

      expect(salirMock).toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith(['/']);
    });

    // Bug real: sin try/catch, un fallo de signOut() (ej. sin conexión) dejaba el botón
    // "Salir" sin hacer nada — mismo bug que ya se había corregido en AdminShellComponent
    // y PortalShellComponent; este navbar genérico se había quedado afuera de ese arreglo.
    it('si falla el cierre de sesión, avisa por AlertService y no navega', async () => {
      estaLogueado.mockReturnValue(true);
      salirMock.mockRejectedValue({ code: 'auth/network-request-failed' });
      crear();
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const alerts = TestBed.inject(AlertService);

      await component.salir();

      expect(navigateSpy).not.toHaveBeenCalled();
      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos. Revisá tu conexión.');
    });
  });
});
