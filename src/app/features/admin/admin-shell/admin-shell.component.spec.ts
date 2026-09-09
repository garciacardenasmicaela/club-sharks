import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { AdminShellComponent } from './admin-shell.component';

@Component({ template: '' })
class BlancoComponent {}

function adminFicha(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'admin-1',
    nombre: 'Marcos',
    apellido: 'Jefe',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'admin@clubsharks.com.ar',
    role: 'admin',
    tier: 'cobre',
    puntosDisponibles: 0,
    puntosVigentes: 0,
    puntosHistoricos: 0,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2020-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('AdminShellComponent', () => {
  let fixture: ComponentFixture<AdminShellComponent>;
  let component: AdminShellComponent;
  let salirMock: ReturnType<typeof vi.fn>;
  let usuarioSignal: ReturnType<typeof signal<AppUser | null>>;

  function crear() {
    TestBed.configureTestingModule({
      imports: [AdminShellComponent],
      providers: [
        // Ruta comodín: alcanza para que RouterLinkActive resuelva sin registrar cada tab.
        provideRouter([{ path: '**', component: BlancoComponent }]),
        { provide: AuthService, useValue: { appUser: usuarioSignal, salir: salirMock } },
      ],
    });
    fixture = TestBed.createComponent(AdminShellComponent);
    component = fixture.componentInstance;
  }

  beforeEach(() => {
    salirMock = vi.fn().mockResolvedValue(undefined);
    usuarioSignal = signal<AppUser | null>(adminFicha());
  });

  afterEach(() => {
    document.body.classList.remove('tema-admin');
  });

  it('se crea correctamente', () => {
    crear();
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('agrega la clase tema-admin al body al iniciar', () => {
    crear();
    fixture.detectChanges();
    expect(document.body.classList.contains('tema-admin')).toBe(true);
  });

  it('saca la clase tema-admin del body al destruirse', () => {
    crear();
    fixture.detectChanges();
    fixture.destroy();
    expect(document.body.classList.contains('tema-admin')).toBe(false);
  });

  it('muestra el nombre del admin logueado y su inicial en el avatar', () => {
    crear();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Marcos');
    expect(fixture.nativeElement.querySelector('.member-avatar').textContent.trim()).toBe('M');
  });

  it('sin usuario logueado, no muestra la sección de cuenta', () => {
    usuarioSignal.set(null);
    crear();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.member-account')).toBeNull();
  });

  it('incluye un tab de Soporte, mismo canal que usa el socio', () => {
    crear();
    fixture.detectChanges();
    expect(component.tabs().map((t) => t.path)).toContain('/admin/soporte');
    expect(fixture.nativeElement.textContent).toContain('Soporte');
  });

  it('renderiza un tab de navegación por cada sección de administración', () => {
    crear();
    fixture.detectChanges();
    const links: NodeListOf<HTMLAnchorElement> = fixture.nativeElement.querySelectorAll(
      '.member-tabs a',
    );
    expect(links.length).toBe(component.tabs().length);
    expect([...links].map((l) => l.getAttribute('href'))).toEqual(
      component.tabs().map((t) => t.path),
    );
  });

  it('sin ser admin de admins, no muestra el tab "Admin"', () => {
    crear();
    fixture.detectChanges();
    expect(component.tabs().map((t) => t.path)).not.toContain('/admin/admins');
    const links: HTMLAnchorElement[] = [...fixture.nativeElement.querySelectorAll('.member-tabs a')];
    expect(links.some((l) => l.getAttribute('href') === '/admin/admins')).toBe(false);
  });

  it('siendo admin de admins, agrega el tab "Admin" entre Métricas y Soporte', () => {
    usuarioSignal.set(adminFicha({ superAdmin: true }));
    crear();
    fixture.detectChanges();

    const paths = component.tabs().map((t) => t.path);
    expect(paths).toContain('/admin/admins');
    expect(paths.indexOf('/admin/admins')).toBeGreaterThan(paths.indexOf('/admin/metricas'));
    expect(paths.indexOf('/admin/admins')).toBeLessThan(paths.indexOf('/admin/soporte'));
  });

  it('marca como activo solo el tab que corresponde a la ruta actual', async () => {
    crear();
    fixture.detectChanges();
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/socios');
    fixture.detectChanges();

    const links: HTMLAnchorElement[] = [
      ...fixture.nativeElement.querySelectorAll('.member-tabs a'),
    ];
    const activos = links.filter((l) => l.getAttribute('aria-selected') === 'true');

    expect(activos.length).toBe(1);
    expect(activos[0].textContent).toContain('Socios');
  });

  it('salir() cierra la sesión y navega a la home', async () => {
    crear();
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await component.salir();

    expect(salirMock).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith(['/']);
  });

  it('click en "Salir" dispara el cierre de sesión', async () => {
    crear();
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.member-logout');
    boton.click();
    await fixture.whenStable();

    expect(salirMock).toHaveBeenCalled();
  });

  // Bug real: sin try/catch, un fallo de signOut() (ej. sin conexión) dejaba el botón
  // "Salir" sin hacer nada — ni cierra sesión, ni avisa, ni navega.
  it('si falla el cierre de sesión, avisa por AlertService y no navega', async () => {
    salirMock.mockRejectedValue({ code: 'auth/network-request-failed' });
    crear();
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const alerts = TestBed.inject(AlertService);

    await component.salir();

    expect(navigateSpy).not.toHaveBeenCalled();
    expect(alerts.pedido()?.tipo).toBe('error');
    expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos. Revisá tu conexión.');
  });
});
