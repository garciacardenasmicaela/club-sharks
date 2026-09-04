import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HistorialAnual } from '../../../core/models/historial.model';
import { AlertService } from '../../../core/services/alert.service';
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
  let recalcularMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  function crear() {
    TestBed.configureTestingModule({
      imports: [HistorialComponent],
      providers: [
        provideRouter([]),
        {
          provide: HistorialService,
          useValue: { listarAnios: listarAniosMock, sembrarEjemplo: sembrarEjemploMock, recalcular: recalcularMock },
        },
      ],
    });
    fixture = TestBed.createComponent(HistorialComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
  }

  beforeEach(() => {
    listarAniosMock = vi.fn();
    sembrarEjemploMock = vi.fn();
    recalcularMock = vi.fn();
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

  describe('recalcular', () => {
    /** recalcular() pide confirmación con AlertService.confirmar() antes de recalcular. */
    function recalcularConfirmado(): Promise<void> {
      const promesa = component.recalcular();
      alerts.confirmarSi();
      return promesa;
    }

    it('sin ningún año tipeado, no hace nada', async () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      await fixture.whenStable();

      await component.recalcular();

      expect(recalcularMock).not.toHaveBeenCalled();
    });

    it('pide confirmación antes de recalcular', async () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      await fixture.whenStable();
      component.anioARecalcular.set(2025);

      component.recalcular();

      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('2025');
    });

    it('si no se confirma, no llama al servicio', async () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      await fixture.whenStable();
      component.anioARecalcular.set(2025);

      const promesa = component.recalcular();
      alerts.cerrar();
      await promesa;

      expect(recalcularMock).not.toHaveBeenCalled();
    });

    it('recalcular un año nuevo (no archivado todavía) lo agrega a la lista, ordenado', async () => {
      listarAniosMock.mockResolvedValue([historialFake({ anio: 2025 })]);
      crear();
      fixture.detectChanges();
      await fixture.whenStable();

      component.anioARecalcular.set(2026);
      recalcularMock.mockResolvedValue(historialFake({ anio: 2026, comprasTotales: 5 }));

      await recalcularConfirmado();

      expect(recalcularMock).toHaveBeenCalledWith(2026);
      expect(component.anios().map((h) => h.anio)).toEqual([2026, 2025]);
      expect(component.anioElegido()).toBe(2026);
      expect(component.anioARecalcular()).toBeNull();
      expect(alerts.pedido()?.tipo).toBe('ok');
    });

    it('recalcular un año ya archivado lo reemplaza en la lista, sin duplicarlo', async () => {
      listarAniosMock.mockResolvedValue([historialFake({ anio: 2025, comprasTotales: 60 })]);
      crear();
      fixture.detectChanges();
      await fixture.whenStable();

      component.anioARecalcular.set(2025);
      recalcularMock.mockResolvedValue(historialFake({ anio: 2025, comprasTotales: 999 }));

      await recalcularConfirmado();

      expect(component.anios().length).toBe(1);
      expect(component.anios()[0].comprasTotales).toBe(999);
    });

    it('mientras hay un recalculo en curso, ignora un segundo pedido', async () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      await fixture.whenStable();
      component.anioARecalcular.set(2025);
      recalcularMock.mockReturnValue(new Promise(() => {}));

      const promesa = component.recalcular();
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.recalculando()).toBe(true);

      await component.recalcular();
      expect(recalcularMock).toHaveBeenCalledTimes(1);
      void promesa;
    });

    it('si falla, avisa por AlertService y no deja recalculando en true', async () => {
      listarAniosMock.mockResolvedValue([]);
      crear();
      await fixture.whenStable();
      component.anioARecalcular.set(2025);
      recalcularMock.mockRejectedValue({ code: 'unavailable' });

      await recalcularConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.recalculando()).toBe(false);
    });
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
