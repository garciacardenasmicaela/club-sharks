import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AppUser } from '../../../core/models/user.model';
import { SETTINGS_POR_DEFECTO } from '../../../core/models/settings.model';
import { AuthService } from '../../../core/services/auth.service';
import { SettingsService } from '../../../core/services/settings.service';
import { PanelComponent } from './panel.component';

function socioBase(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'socio-1',
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '3815551234',
    fechaNacimiento: '1990-01-01',
    email: 'ana@test.com',
    role: 'socio',
    tier: 'cobre',
    puntosDisponibles: 1200,
    puntosVigentes: 5000,
    puntosHistoricos: 5000,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2025-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('PanelComponent', () => {
  let fixture: ComponentFixture<PanelComponent>;
  let component: PanelComponent;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;
  let estaVerificadoSignal: ReturnType<typeof signal<boolean>>;
  let recargarFichaMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    appUserSignal = signal<AppUser | null>(null);
    estaVerificadoSignal = signal(true);
    recargarFichaMock = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      imports: [PanelComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            appUser: appUserSignal,
            estaVerificado: estaVerificadoSignal,
            recargarFicha: recargarFichaMock,
          },
        },
        {
          provide: SettingsService,
          useValue: {
            cargar: vi.fn().mockResolvedValue(SETTINGS_POR_DEFECTO),
            lemaVisible: vi.fn().mockReturnValue('Bienvenido al Club Sharks. Cada compra suma.'),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(PanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('se crea correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('al crearse, le pide a AuthService que recargue la ficha (los puntos pueden haber cambiado en caja)', () => {
    expect(recargarFichaMock).toHaveBeenCalled();
  });

  it('sin correo verificado, muestra el aviso con el link a /verificar', () => {
    estaVerificadoSignal.set(false);
    fixture.detectChanges();
    const aviso = fixture.nativeElement.querySelector('.verificacion-pendiente');
    expect(aviso).toBeTruthy();
    expect(aviso.textContent).toContain('todavía no está verificado');
  });

  it('con correo verificado, no muestra el aviso', () => {
    estaVerificadoSignal.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.verificacion-pendiente')).toBeFalsy();
  });

  it('sin ficha cargada todavía, no renderiza el dashboard', () => {
    appUserSignal.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-dashboard-view')).toBeFalsy();
  });

  it('con la ficha del socio disponible, renderiza el dashboard con esos datos', () => {
    appUserSignal.set(socioBase({ nombre: 'Beltrán' }));
    fixture.detectChanges();
    const dashboard = fixture.nativeElement.querySelector('app-dashboard-view');
    expect(dashboard).toBeTruthy();
    expect(dashboard.textContent).toContain('Beltrán');
  });
});
