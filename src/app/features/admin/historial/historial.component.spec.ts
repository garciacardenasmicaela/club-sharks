import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HistorialAnual } from '../../../core/models/historial.model';
import { HistorialService } from '../../../core/services/historial.service';
import { HistorialComponent } from './historial.component';

function historialFake(overrides: Partial<HistorialAnual> = {}): HistorialAnual {
  return {
    anio: 2025,
    facturacionTotal: 120_000,
    facturacionPorMes: [
      { mes: 1, total: 5000 },
      { mes: 2, total: 7000 },
      { mes: 3, total: 0 },
    ],
    comprasTotales: 60,
    ticketPromedio: 2000,
    puntosOtorgados: 12_000,
    altasDelAnio: 30,
    cuponesEmitidos: 8,
    cuponesUsados: 5,
    generadoEn: '2026-01-01T00:00:00.000Z',
    esEjemplo: false,
    ...overrides,
  };
}

describe('HistorialComponent', () => {
  let fixture: ComponentFixture<HistorialComponent>;
  let component: HistorialComponent;
  let listarAniosMock: ReturnType<typeof vi.fn>;
  let sembrarEjemploMock: ReturnType<typeof vi.fn>;

  function crear() {
    TestBed.configureTestingModule({
      imports: [HistorialComponent],
      providers: [
        provideRouter([]),
        {
          provide: HistorialService,
          useValue: { listarAnios: listarAniosMock, sembrarEjemplo: sembrarEjemploMock },
        },
      ],
    });
    fixture = TestBed.createComponent(HistorialComponent);
    component = fixture.componentInstance;
  }

  beforeEach(() => {
    listarAniosMock = vi.fn();
    sembrarEjemploMock = vi.fn();
  });

  it('se crea correctamente y arranca cargando', () => {
    listarAniosMock.mockResolvedValue([]);
    crear();
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(component.cargando()).toBe(true);
  });

  it('al cargar los años, elige automáticamente el más reciente (el primero de la lista)', async () => {
    listarAniosMock.mockResolvedValue([historialFake({ anio: 2025 }), historialFake({ anio: 2024 })]);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cargando()).toBe(false);
    expect(component.anioElegido()).toBe(2025);
    expect(component.elegido()?.anio).toBe(2025);
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    listarAniosMock.mockRejectedValue(new Error('sin conexión'));
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.error()).toBe('sin conexión');
    expect(component.cargando()).toBe(false);
  });

  it('sin años archivados, ofrece cargar el 2025 de ejemplo y no elige ningún año', async () => {
    listarAniosMock.mockResolvedValue([]);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.anios().length).toBe(0);
    expect(component.anioElegido()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Todavía no hay ningún año cerrado');
  });

  it('sembrarEjemplo() carga el año de ejemplo devuelto por el servicio y lo elige', async () => {
    listarAniosMock.mockResolvedValue([]);
    const ejemplo = historialFake({ anio: 2025, esEjemplo: true });
    sembrarEjemploMock.mockResolvedValue(ejemplo);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();

    await component.sembrarEjemplo();

    expect(component.anios()).toEqual([ejemplo]);
    expect(component.anioElegido()).toBe(2025);
    expect(component.sembrando()).toBe(false);
  });

  it('sembrarEjemplo() no hace nada si ya está en curso', async () => {
    listarAniosMock.mockResolvedValue([]);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();

    component.sembrando.set(true);
    await component.sembrarEjemplo();

    expect(sembrarEjemploMock).not.toHaveBeenCalled();
  });

  it('si falla sembrarEjemplo(), muestra el error y no deja sembrando en true', async () => {
    listarAniosMock.mockResolvedValue([]);
    sembrarEjemploMock.mockRejectedValue(new Error('no se pudo sembrar'));
    crear();
    fixture.detectChanges();
    await fixture.whenStable();

    await component.sembrarEjemplo();

    expect(component.error()).toBe('no se pudo sembrar');
    expect(component.sembrando()).toBe(false);
  });

  it('elegir otro año con los botones del selector cambia el año mostrado', async () => {
    listarAniosMock.mockResolvedValue([historialFake({ anio: 2025 }), historialFake({ anio: 2024 })]);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const botones: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll(
      '.selector-anio button',
    );
    expect(botones.length).toBe(2);

    botones[1].click();
    fixture.detectChanges();

    expect(component.anioElegido()).toBe(2024);
  });

  describe('nombreMes', () => {
    it('traduce el número de mes a su nombre en español', () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      expect(component.nombreMes(1)).toBe('Enero');
      expect(component.nombreMes(12)).toBe('Diciembre');
    });

    it('con un número de mes inválido, devuelve el número tal cual', () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      expect(component.nombreMes(13)).toBe('13');
      expect(component.nombreMes(0)).toBe('0');
    });
  });

  describe('mesesFiltrados', () => {
    it('sin mes elegido, devuelve los 12 meses del año', () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      const h = historialFake();
      expect(component.mesesFiltrados(h)).toEqual(h.facturacionPorMes);
    });

    it('con un mes elegido, filtra solo ese mes', () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      const h = historialFake();
      component.mesElegido.set(2);
      expect(component.mesesFiltrados(h)).toEqual([{ mes: 2, total: 7000 }]);
    });
  });
});
