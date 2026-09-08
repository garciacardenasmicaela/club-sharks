import { TestBed } from '@angular/core/testing';
import { Coupon } from '../models/coupon.model';
import { Transaction } from '../models/transaction.model';
import { AppUser, TierId } from '../models/user.model';
import { CouponService } from './coupon.service';
import { MetricsService } from './metrics.service';
import { PointsService } from './points.service';
import { UserService } from './user.service';

function socio(uid: string, overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid,
    nombre: 'Ana',
    apellido: 'Test',
    dni: uid,
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: `${uid}@test.com`,
    role: 'socio',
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

function movimiento(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-' + Math.random(),
    uid: 'socio-1',
    tipo: 'compra',
    monto: 1000,
    puntos: 100,
    descripcion: 'Compra',
    operadorUid: 'op-1',
    fecha: '2026-06-10T12:00:00.000Z',
    ...overrides,
  };
}

function cupon(overrides: Partial<Coupon> = {}): Coupon {
  return {
    codigo: 'SHARK-AB12',
    uid: 'socio-1',
    socioNombre: 'Ana',
    tipo: 'premio',
    rewardId: 'reward-1',
    rewardNombre: 'Botella',
    costoPuntos: 500,
    descuentoPorcentaje: null,
    estado: 'disponible',
    creadoEn: '2026-06-01T00:00:00.000Z',
    vencimiento: '2099-01-01T00:00:00.000Z',
    usadoEn: null,
    usadoPorUid: null,
    ...overrides,
  };
}

describe('MetricsService', () => {
  let service: MetricsService;
  let listarMock: ReturnType<typeof vi.fn>;
  let movimientosDesdeMock: ReturnType<typeof vi.fn>;
  let emitidosRecientesMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // "Hoy" fijo, así las ventanas de 30 días y de 6 meses dan siempre el mismo resultado.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));

    listarMock = vi.fn().mockResolvedValue([]);
    movimientosDesdeMock = vi.fn().mockResolvedValue([]);
    emitidosRecientesMock = vi.fn().mockResolvedValue([]);

    TestBed.configureTestingModule({
      providers: [
        MetricsService,
        { provide: UserService, useValue: { listar: listarMock } },
        { provide: PointsService, useValue: { movimientosDesde: movimientosDesdeMock } },
        { provide: CouponService, useValue: { emitidosRecientes: emitidosRecientesMock } },
      ],
    });
    service = TestBed.inject(MetricsService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cuenta socios totales, verificados y por nivel', async () => {
    listarMock.mockResolvedValue([
      socio('a', { tier: 'cobre', emailVerificado: true }),
      socio('b', { tier: 'silver', emailVerificado: false }),
      socio('c', { tier: 'silver', emailVerificado: true }),
    ]);

    const m = await service.calcular();

    expect(m.sociosTotales).toBe(3);
    expect(m.sociosVerificados).toBe(2);
    expect(m.sociosPorTier['cobre' as TierId]).toBe(1);
    expect(m.sociosPorTier['silver' as TierId]).toBe(2);
    expect(m.sociosPorTier['gold' as TierId]).toBe(0);
    expect(m.sociosPorTier['elite' as TierId]).toBe(0);
  });

  it('cuenta altas de los últimos 30 días, no más viejas', async () => {
    listarMock.mockResolvedValue([
      socio('reciente', { creadoEn: '2026-06-01T00:00:00.000Z' }), // 14 días antes: adentro
      socio('vieja', { creadoEn: '2026-04-01T00:00:00.000Z' }), // afuera
    ]);

    const m = await service.calcular();
    expect(m.altasUltimos30Dias).toBe(1);
  });

  it('solo suma compras de los últimos 30 días para facturación y ticket promedio, ignorando canjes/ajustes', async () => {
    movimientosDesdeMock.mockResolvedValue([
      movimiento({ tipo: 'compra', monto: 1000, fecha: '2026-06-10T00:00:00.000Z' }), // adentro
      movimiento({ tipo: 'compra', monto: 3000, fecha: '2026-06-14T00:00:00.000Z' }), // adentro
      movimiento({ tipo: 'compra', monto: 5000, fecha: '2026-01-01T00:00:00.000Z' }), // afuera (30 días)
      movimiento({ tipo: 'canje', monto: null, puntos: -500, fecha: '2026-06-10T00:00:00.000Z' }),
      movimiento({ tipo: 'ajuste', monto: null, puntos: 200, fecha: '2026-06-10T00:00:00.000Z' }),
    ]);

    const m = await service.calcular();

    expect(m.comprasUltimos30Dias).toBe(2);
    expect(m.facturacionUltimos30Dias).toBe(4000);
    expect(m.ticketPromedio).toBe(2000);
  });

  // Bug que este test evita reintroducir: antes se pedían "los últimos 1000 movimientos"
  // (un límite por CANTIDAD) en vez de "los movimientos desde hace 6 meses" (un límite por
  // FECHA) — con más de 1000 transacciones en la ventana que Métricas mira, una parte de
  // esos días quedaba afuera del cálculo sin ningún aviso, mostrando una facturación menor
  // a la real.
  it('pide los movimientos por rango de fecha (6 meses atrás), no por una cantidad fija', async () => {
    await service.calcular();
    expect(movimientosDesdeMock).toHaveBeenCalledTimes(1);
    const desde: Date = movimientosDesdeMock.mock.calls[0][0];
    expect(desde.toISOString()).toBe('2025-12-15T12:00:00.000Z'); // "hoy" (fake) menos 6 meses
  });

  it('el ticket promedio es 0 si no hubo compras en los últimos 30 días', async () => {
    movimientosDesdeMock.mockResolvedValue([]);
    const m = await service.calcular();
    expect(m.ticketPromedio).toBe(0);
    expect(m.facturacionUltimos30Dias).toBe(0);
  });

  it('suma los puntos disponibles de todos los socios como puntos en circulación', async () => {
    listarMock.mockResolvedValue([
      socio('a', { puntosDisponibles: 100 }),
      socio('b', { puntosDisponibles: 250 }),
    ]);
    const m = await service.calcular();
    expect(m.puntosEnCirculacion).toBe(350);
  });

  it('cuenta cupones emitidos y usados', async () => {
    emitidosRecientesMock.mockResolvedValue([
      cupon({ estado: 'usado' }),
      cupon({ estado: 'disponible' }),
      cupon({ estado: 'usado' }),
    ]);
    const m = await service.calcular();
    expect(m.cuponesEmitidos).toBe(3);
    expect(m.cuponesUsados).toBe(2);
  });

  it('agrupa la facturación en los últimos 6 meses, con los meses sin ventas en cero', async () => {
    movimientosDesdeMock.mockResolvedValue([
      movimiento({ tipo: 'compra', monto: 1000, fecha: '2026-06-05T12:00:00.000Z' }),
      movimiento({ tipo: 'compra', monto: 500, fecha: '2026-04-20T12:00:00.000Z' }),
      // Fuera de la ventana de 6 meses (hoy es junio 2026): no debería contarse en ningún mes.
      movimiento({ tipo: 'compra', monto: 999_999, fecha: '2025-01-01T12:00:00.000Z' }),
    ]);

    const m = await service.calcular();

    expect(m.facturacionMensual.map((f) => f.mes)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
    ]);
    expect(m.facturacionMensual.find((f) => f.mes === '2026-06')?.total).toBe(1000);
    expect(m.facturacionMensual.find((f) => f.mes === '2026-04')?.total).toBe(500);
    expect(m.facturacionMensual.find((f) => f.mes === '2026-01')?.total).toBe(0);
    const totalGeneral = m.facturacionMensual.reduce((t, f) => t + f.total, 0);
    expect(totalGeneral).toBe(1500); // la compra de 2025 quedó afuera
  });
});
