import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SETTINGS_POR_DEFECTO } from '../../../core/models/settings.model';
import { AppUser } from '../../../core/models/user.model';
import { SettingsService } from '../../../core/services/settings.service';
import { enmascararDni, enmascararEmail } from '../../../core/utils/mask';
import { DashboardViewComponent } from './dashboard-view.component';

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
    ultimaCompra: '2026-01-15T00:00:00.000Z',
    creadoEn: '2025-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('DashboardViewComponent', () => {
  let fixture: ComponentFixture<DashboardViewComponent>;
  let component: DashboardViewComponent;
  let cargarMock: ReturnType<typeof vi.fn>;
  let lemaVisibleMock: ReturnType<typeof vi.fn>;

  function crear(socio: AppUser, mostrarAcciones?: boolean) {
    fixture = TestBed.createComponent(DashboardViewComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('socio', socio);
    if (mostrarAcciones !== undefined) fixture.componentRef.setInput('mostrarAcciones', mostrarAcciones);
    fixture.detectChanges();
  }

  beforeEach(() => {
    cargarMock = vi.fn().mockResolvedValue(SETTINGS_POR_DEFECTO);
    lemaVisibleMock = vi.fn().mockReturnValue('Bienvenido al Club Sharks. Cada compra suma.');

    TestBed.configureTestingModule({
      imports: [DashboardViewComponent],
      providers: [
        provideRouter([]),
        { provide: SettingsService, useValue: { cargar: cargarMock, lemaVisible: lemaVisibleMock } },
      ],
    });
  });

  it('se crea correctamente', () => {
    crear(socioBase());
    expect(component).toBeTruthy();
  });

  describe('lema del día', () => {
    it('arranca cargando y muestra el spinner', () => {
      crear(socioBase());
      expect(component.cargandoLema()).toBe(true);
      expect(fixture.nativeElement.querySelector('.spinner')).toBeTruthy();
    });

    it('al resolver, muestra el lema y deja de cargar', async () => {
      crear(socioBase());
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.cargandoLema()).toBe(false);
      expect(component.lema()).toBe('Bienvenido al Club Sharks. Cada compra suma.');
      expect(fixture.nativeElement.textContent).toContain('Bienvenido al Club Sharks');
    });

    it('si settings.cargar() falla, igual cae al lema por defecto sin quedar colgado', async () => {
      cargarMock.mockRejectedValue(new Error('red caída'));
      crear(socioBase());
      await fixture.whenStable();

      expect(component.cargandoLema()).toBe(false);
      expect(component.lema()).toBe('Bienvenido al Club Sharks. Cada compra suma.');
    });
  });

  describe('estado de la cuenta', () => {
    it('muestra la pill de cuenta activa cuando el socio está activo', () => {
      crear(socioBase({ activo: true }));
      expect(fixture.nativeElement.querySelector('.status-pill')).toBeTruthy();
    });

    it('no muestra la pill cuando el socio no está activo', () => {
      crear(socioBase({ activo: false }));
      expect(fixture.nativeElement.querySelector('.status-pill')).toBeFalsy();
    });
  });

  describe('nivel y copia según tier', () => {
    it('cobre', () => {
      crear(socioBase({ tier: 'cobre' }));
      expect(component.nivel().nombre).toBe('Cobre');
      expect(component.copiaNivel()).toBe('El inicio de tu recorrido dentro de la tribu.');
    });

    it('silver', () => {
      crear(socioBase({ tier: 'silver', puntosVigentes: 25_000 }));
      expect(component.nivel().nombre).toBe('Silver');
      expect(component.copiaNivel()).toBe('Ya desbloqueaste mejores recompensas.');
    });

    it('gold', () => {
      crear(socioBase({ tier: 'gold', puntosVigentes: 65_000 }));
      expect(component.nivel().nombre).toBe('Gold');
      expect(component.copiaNivel()).toBe('Prioridad y promociones únicas te acompañan.');
    });

    it('elite', () => {
      crear(socioBase({ tier: 'elite', puntosVigentes: 700_000 }));
      expect(component.nivel().nombre).toBe('Elite');
      expect(component.copiaNivel()).toBe('La experiencia Sharks completa, al máximo.');
    });
  });

  describe('próximo nivel y progreso', () => {
    it('con margen para subir, calcula los puntos que faltan y el progreso del tramo', () => {
      crear(socioBase({ tier: 'cobre', puntosVigentes: 5000 }));
      expect(component.proximo()?.nombre).toBe('Silver');
      expect(component.faltan()).toBe(45_000);
      expect(component.progreso()).toBe(10);
    });

    it('en el tope del club, no hay próximo nivel y el progreso es 100%', () => {
      crear(socioBase({ tier: 'elite', puntosVigentes: 700_000 }));
      expect(component.proximo()).toBeNull();
      expect(component.faltan()).toBe(0);
      expect(component.progreso()).toBe(100);
      expect(fixture.nativeElement.textContent).toContain('Nivel máximo');
    });
  });

  describe('beneficio fijo', () => {
    it('el 5% de descuento se muestra en los cuatro niveles', () => {
      for (const tier of ['cobre', 'silver', 'gold', 'elite'] as const) {
        crear(socioBase({ tier }));
        expect(fixture.nativeElement.textContent).toContain('5% OFF');
      }
    });

    it('en Cobre/Silver el descuento no muestra tope', () => {
      crear(socioBase({ tier: 'silver', puntosVigentes: 100_000 }));
      expect(fixture.nativeElement.textContent).toContain('todas tus compras');
      expect(fixture.nativeElement.textContent).not.toContain('hasta');
    });

    it('en Gold/Elite el descuento avisa el tope de $500.000', () => {
      crear(socioBase({ tier: 'gold', puntosVigentes: 350_000 }));
      // DecimalPipe sin locale explícito usa el default de Angular (en-US): separador de
      // miles con coma, no punto — mismo criterio que el resto de la app (ver "15,000
      // puntos" en los mensajes de compra).
      expect(fixture.nativeElement.textContent).toContain('hasta 500,000');
    });
  });

  // Bug real reportado en vivo: en "Tu nivel actual" solo se veían los créditos
  // disponibles — nada indicaba cuántos PUNTOS tenía el socio (los que definen el nivel),
  // y eso confundía "cuánto me falta para subir de nivel" con "cuánto tengo para gastar".
  describe('puntos vigentes y créditos disponibles, juntos en "Tu nivel actual"', () => {
    it('muestra los puntos vigentes (definen el nivel) y los créditos disponibles (para canjear)', () => {
      crear(socioBase({ puntosVigentes: 5000, puntosDisponibles: 1200 }));
      const puntos: HTMLElement = fixture.nativeElement.querySelector('.level-points strong');
      const creditos: HTMLElement = fixture.nativeElement.querySelector('.points-balance strong');

      expect(puntos.textContent?.trim()).toBe('5,000');
      expect(creditos.textContent?.trim()).toBe('1,200');
      expect(fixture.nativeElement.textContent).toContain('puntos vigentes');
      expect(fixture.nativeElement.textContent).toContain('créditos disponibles');
    });
  });

  describe('datos enmascarados', () => {
    it('dniEnmascarado/emailEnmascarado usan las utilidades de mask.ts', () => {
      crear(socioBase({ dni: '30111222', email: 'ana@test.com' }));
      expect(component.dniEnmascarado()).toBe(enmascararDni('30111222'));
      expect(component.emailEnmascarado()).toBe(enmascararEmail('ana@test.com'));
    });
  });

  describe('ultimaCompra', () => {
    it('formatea la fecha ISO en formato es-AR', () => {
      crear(socioBase({ ultimaCompra: '2026-01-15T00:00:00.000Z' }));
      expect(component.ultimaCompra()).toBe(new Date('2026-01-15T00:00:00.000Z').toLocaleDateString('es-AR'));
    });

    it('sin compras todavía, dice "Sin registros"', () => {
      crear(socioBase({ ultimaCompra: null }));
      expect(component.ultimaCompra()).toBe('Sin registros');
    });
  });

  describe('mostrarAcciones', () => {
    it('por default, muestra los links de acción', () => {
      crear(socioBase());
      expect(fixture.nativeElement.querySelector('a.inline-action')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('a.primary-action')).toBeTruthy();
    });

    it('en false (vista previa de admin), los oculta', () => {
      crear(socioBase(), false);
      expect(fixture.nativeElement.querySelector('a.inline-action')).toBeFalsy();
      expect(fixture.nativeElement.querySelector('a.primary-action')).toBeFalsy();
    });
  });
});
