import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { gsap } from 'gsap';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { PortalShellComponent } from './portal-shell.component';

// jsdom no implementa window.matchMedia — el componente lo llama de forma sincrónica al
// construirse (para saber si respeta prefers-reduced-motion), así que sin esto ni siquiera
// llega a crearse.
window.matchMedia =
  window.matchMedia ||
  ((query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList);

function fichaBase(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'socio-1',
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'ana@test.com',
    role: 'socio',
    tier: 'silver',
    puntosDisponibles: 0,
    puntosVigentes: 0,
    puntosHistoricos: 0,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2026-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('PortalShellComponent', () => {
  let fixture: ComponentFixture<PortalShellComponent>;
  let component: PortalShellComponent;
  let salirMock: ReturnType<typeof vi.fn>;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;

  function crear() {
    fixture = TestBed.createComponent(PortalShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    salirMock = vi.fn().mockResolvedValue(undefined);
    appUserSignal = signal<AppUser | null>(fichaBase());
    document.body.classList.remove('tema-portal');

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { appUser: appUserSignal, salir: salirMock } },
      ],
    });
  });

  afterEach(() => {
    document.body.classList.remove('tema-portal');
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  it('ngOnInit agrega la clase de tema del portal al body, y ngOnDestroy la saca', () => {
    crear();
    expect(document.body.classList.contains('tema-portal')).toBe(true);

    fixture.destroy();
    expect(document.body.classList.contains('tema-portal')).toBe(false);
  });

  it('sin sesión, no muestra la cuenta del socio en el header', () => {
    appUserSignal.set(null);
    crear();
    expect(fixture.nativeElement.querySelector('.member-account')).toBeNull();
  });

  it('con sesión, muestra el nombre y el nivel del socio', () => {
    crear();
    const cuenta = fixture.nativeElement.querySelector('.member-account');
    expect(cuenta.textContent).toContain('Ana');
    expect(cuenta.textContent).toContain('Silver');
  });

  it('nombreTier() capitaliza la primera letra del nivel', () => {
    crear();
    expect(component.nombreTier('elite')).toBe('Elite');
    expect(component.nombreTier('cobre')).toBe('Cobre');
  });

  it('el botón "Salir" cierra sesión y navega al inicio', async () => {
    crear();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.member-logout');
    boton.click();
    await fixture.whenStable();

    expect(salirMock).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/']);
  });

  // Bug real: sin try/catch, un fallo de signOut() (ej. sin conexión) dejaba el botón
  // "Salir" sin hacer nada — ni cierra sesión, ni avisa, ni navega.
  it('si falla el cierre de sesión, avisa por AlertService y no navega', async () => {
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

  it('alCambiarPanel() no anima en la primera carga, pero sí en cambios posteriores', () => {
    crear();
    const gsapFromSpy = vi.spyOn(gsap, 'from').mockReturnValue({} as gsap.core.Tween);
    gsapFromSpy.mockClear();

    component.alCambiarPanel();
    expect(gsapFromSpy).not.toHaveBeenCalled();

    component.alCambiarPanel();
    expect(gsapFromSpy).toHaveBeenCalledWith('#member-content', expect.objectContaining({ opacity: 0 }));
  });

  it('expone las 8 pestañas del portal', () => {
    crear();
    expect(component.tabs.length).toBe(8);
    expect(component.tabs.map((t) => t.path)).toContain('/socio/premios');
  });
});
