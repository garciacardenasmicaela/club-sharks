import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClubMetrics, MetricsService } from '../../../core/services/metrics.service';
import { MetricasComponent } from './metricas.component';

function metricasFake(overrides: Partial<ClubMetrics> = {}): ClubMetrics {
  return {
    sociosTotales: 100,
    sociosVerificados: 80,
    sociosPorTier: { cobre: 40, silver: 30, gold: 20, elite: 10 },
    altasUltimos30Dias: 5,
    facturacionUltimos30Dias: 50_000,
    comprasUltimos30Dias: 25,
    ticketPromedio: 2000,
    puntosEnCirculacion: 300_000,
    cuponesEmitidos: 10,
    cuponesUsados: 4,
    facturacionMensual: [
      { mes: '2026-01', total: 1000 },
      { mes: '2026-02', total: 3000 },
    ],
    ...overrides,
  };
}

describe('MetricasComponent', () => {
  let fixture: ComponentFixture<MetricasComponent>;
  let component: MetricasComponent;
  let calcularMock: ReturnType<typeof vi.fn>;

  function crear() {
    TestBed.configureTestingModule({
      imports: [MetricasComponent],
      providers: [provideRouter([]), { provide: MetricsService, useValue: { calcular: calcularMock } }],
    });
    fixture = TestBed.createComponent(MetricasComponent);
    component = fixture.componentInstance;
  }

  beforeEach(() => {
    calcularMock = vi.fn();
  });

  it('se crea correctamente y arranca cargando', () => {
    calcularMock.mockResolvedValue(metricasFake());
    crear();
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(component.cargando()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Calculando métricas');
  });

  it('al resolver, guarda las métricas y deja de cargar', async () => {
    const datos = metricasFake({ sociosTotales: 42 });
    calcularMock.mockResolvedValue(datos);
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cargando()).toBe(false);
    expect(component.metricas()).toEqual(datos);
    expect(fixture.nativeElement.textContent).toContain('42');
  });

  it('si falla el cálculo, muestra el mensaje de error y deja de cargar', async () => {
    calcularMock.mockRejectedValue(new Error('no se pudo calcular'));
    crear();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cargando()).toBe(false);
    expect(component.error()).toBe('no se pudo calcular');
    expect(fixture.nativeElement.textContent).toContain('no se pudo calcular');
  });

  describe('porcentajeTier', () => {
    it('calcula el porcentaje de socios de un nivel sobre el total', async () => {
      calcularMock.mockResolvedValue(
        metricasFake({ sociosTotales: 100, sociosPorTier: { cobre: 25, silver: 0, gold: 0, elite: 0 } }),
      );
      crear();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.porcentajeTier('cobre')).toBe(25);
    });

    it('da 0 si todavía no hay métricas cargadas', () => {
      calcularMock.mockResolvedValue(metricasFake());
      crear();
      // sin detectChanges/await: la carga async todavía no resolvió
      expect(component.porcentajeTier('cobre')).toBe(0);
    });

    it('da 0 si no hay socios, para no dividir por cero', async () => {
      calcularMock.mockResolvedValue(
        metricasFake({ sociosTotales: 0, sociosPorTier: { cobre: 0, silver: 0, gold: 0, elite: 0 } }),
      );
      crear();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.porcentajeTier('cobre')).toBe(0);
    });
  });

  describe('maximoMensual / porcentajeMes', () => {
    it('toma el mes con mayor facturación como el 100%', async () => {
      calcularMock.mockResolvedValue(
        metricasFake({
          facturacionMensual: [
            { mes: '2026-01', total: 1000 },
            { mes: '2026-02', total: 4000 },
          ],
        }),
      );
      crear();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.maximoMensual()).toBe(4000);
      expect(component.porcentajeMes(1000)).toBe(25);
      expect(component.porcentajeMes(4000)).toBe(100);
    });

    it('sin compras registradas, el máximo es 0 y no se calculan porcentajes', async () => {
      calcularMock.mockResolvedValue(metricasFake({ facturacionMensual: [] }));
      crear();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.maximoMensual()).toBe(0);
      expect(component.porcentajeMes(500)).toBe(0);
      expect(fixture.nativeElement.textContent).toContain('Todavía no hay compras registradas');
    });
  });
});
