import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import * as QRCode from 'qrcode';
import { AppUser } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { enmascararDni } from '../../../core/utils/mask';
import { CarnetComponent, PREFIJO_QR_CARNET } from './carnet.component';

// El componente dibuja el QR con la librería `qrcode` sobre un <canvas>, que jsdom no
// renderiza de verdad — se mockea la librería entera para no depender de su canvas nativo.
vi.mock('qrcode', () => ({
  toCanvas: vi.fn().mockResolvedValue(undefined),
}));

const toCanvasMock = vi.mocked(QRCode.toCanvas);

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
    tier: 'silver',
    puntosDisponibles: 1200,
    puntosVigentes: 25_000,
    puntosHistoricos: 25_000,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2025-03-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('CarnetComponent', () => {
  let fixture: ComponentFixture<CarnetComponent>;
  let component: CarnetComponent;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;

  function crear() {
    fixture = TestBed.createComponent(CarnetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    appUserSignal = signal<AppUser | null>(null);

    TestBed.configureTestingModule({
      imports: [CarnetComponent],
      providers: [{ provide: AuthService, useValue: { appUser: appUserSignal } }],
    });
  });

  it('se crea correctamente sin ficha cargada, sin intentar dibujar el QR', async () => {
    crear();
    await fixture.whenStable();
    expect(component).toBeTruthy();
    expect(toCanvasMock).not.toHaveBeenCalled();
  });

  it('con la ficha del socio, dibuja el carnet con sus datos', () => {
    appUserSignal.set(socioBase({ nombre: 'Ana', apellido: 'Test' }));
    crear();
    expect(fixture.nativeElement.textContent).toContain('Ana Test');
    expect(fixture.nativeElement.textContent).toContain('Nivel Silver');
  });

  // Bug real reportado en vivo: el carnet no mostraba ni los puntos (definen el nivel) ni
  // los créditos (lo que se puede canjear) — nada distinguía uno del otro acá tampoco.
  it('muestra los puntos vigentes y los créditos disponibles, por separado', () => {
    appUserSignal.set(socioBase({ puntosVigentes: 25_000, puntosDisponibles: 1200 }));
    crear();
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Puntos vigentes');
    expect(texto).toContain('25,000');
    expect(texto).toContain('Créditos disponibles');
    expect(texto).toContain('1,200');
  });

  it('dibuja el QR con el uid prefijado y las opciones esperadas', async () => {
    appUserSignal.set(socioBase({ uid: 'socio-42' }));
    crear();
    await fixture.whenStable();

    expect(toCanvasMock).toHaveBeenCalledTimes(1);
    const [canvas, contenido, opciones] = toCanvasMock.mock.calls[0];
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);
    expect(contenido).toBe(`${PREFIJO_QR_CARNET}socio-42`);
    expect(opciones).toEqual({ width: 72, margin: 0, color: { dark: '#05090e', light: '#ffffff' } });
  });

  it('muestra el estado activo/inactivo del socio', () => {
    appUserSignal.set(socioBase({ activo: false }));
    crear();
    expect(fixture.nativeElement.textContent).toContain('Socio inactivo');
  });

  // Bug real reportado en vivo: la etiqueta "Nivel X" del carnet decía el nombre correcto
  // pero SIEMPRE se veía con los colores de Cobre — nunca tuvo clase de nivel puesta, así
  // que el CSS de color por nivel (agregado junto con este fix) no tenía nada a lo que
  // engancharse. Mismo bug hermano que la medalla del panel (".member-badge.badge-X").
  it('la etiqueta de nivel lleva la clase "badge-<tier>" para el color correcto', () => {
    appUserSignal.set(socioBase({ tier: 'elite' }));
    crear();
    const etiqueta = fixture.nativeElement.querySelector('.pass-level');
    expect(etiqueta.classList.contains('badge-elite')).toBe(true);
    expect(etiqueta.textContent.trim()).toBe('Nivel Elite');
  });

  // Bug real: sin manejo de error, un fallo de QRCode.toCanvas() quedaba como una promesa
  // rechazada sin capturar — el socio veía el recuadro vacío sin ningún indicio de qué
  // pasó, justo en la única pantalla pensada para mostrar en caja.
  it('si falla la generación del QR, avisa y sugiere el DNI como alternativa', async () => {
    toCanvasMock.mockRejectedValue(new Error('canvas no disponible'));
    appUserSignal.set(socioBase());
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.error()).toBe(
      'No pudimos generar tu código QR. Recargá la página o mostrá tu DNI en caja mientras tanto.',
    );
    expect(fixture.nativeElement.textContent).toContain('No pudimos generar tu código QR');
  });

  describe('nivel()', () => {
    it('devuelve el nombre del tier definido en club-rules', () => {
      crear();
      expect(component.nivel('gold')).toBe('Gold');
      expect(component.nivel('cobre')).toBe('Cobre');
    });
  });

  describe('desde()', () => {
    it('formatea la fecha ISO como mes y año en español', () => {
      crear();
      const esperado = new Date('2025-03-01T00:00:00.000Z').toLocaleDateString('es-AR', {
        month: 'long',
        year: 'numeric',
      });
      expect(component.desde('2025-03-01T00:00:00.000Z')).toBe(esperado);
    });
  });

  describe('dniEnmascarado', () => {
    it('usa la utilidad de mask.ts sobre el DNI del socio', () => {
      appUserSignal.set(socioBase({ dni: '30111222' }));
      crear();
      expect(component.dniEnmascarado()).toBe(enmascararDni('30111222'));
    });

    it('sin socio, no revienta y enmascara un string vacío', () => {
      crear();
      expect(component.dniEnmascarado()).toBe(enmascararDni(''));
    });
  });
});
