import { TestBed } from '@angular/core/testing';
import { Firestore, getDoc, getDocs, runTransaction, where } from '@angular/fire/firestore';
import { AppUser } from '../models/user.model';
import { PointsService } from './points.service';

// Sin importOriginal: mezclar el importOriginal de un módulo de @angular/fire con otro
// spec de la suite que mockea un módulo hermano (auth/functions) sin importOriginal
// dispara un ciclo de inicialización en el hoist de vi.mock. Alcanza con exportar
// `Firestore` (el token de DI) además de las funciones que se usan de verdad.
//
// `doc()` con un solo argumento (la colección) simula el id autogenerado que usan
// registrarCompra/ajustar para el movimiento — se llama tanto con (firestore, 'users', uid)
// como con (colección) sola, por eso arma el path con lo que le llegue.
vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((...args: unknown[]) => {
    if (args.length === 1) return { path: `${(args[0] as { path: string }).path}/auto-id` };
    const [, ...segments] = args;
    return { path: segments.join('/') };
  }),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn((col) => col),
  runTransaction: vi.fn(),
  where: vi.fn(),
}));

const getDocMock = vi.mocked(getDoc);
const getDocsMock = vi.mocked(getDocs);
const runTransactionMock = vi.mocked(runTransaction);
const whereMock = vi.mocked(where);

/** Snapshot de consulta con documentos vacíos: nadie acumuló puntos en la ventana de vigencia. */
function snapshotVacio() {
  return { docs: [] } as unknown as Awaited<ReturnType<typeof getDocs>>;
}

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
    tier: 'cobre',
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

describe('PointsService', () => {
  let service: PointsService;

  beforeEach(() => {
    vi.clearAllMocks();
    getDocsMock.mockResolvedValue(snapshotVacio());
    // tierActual() lee la ficha antes de sumar la ventana de vigencia, para saber si le
    // toca la ventana de 6 meses (Cobre/Silver) o de 3 (Gold/Elite) — default cobre acá,
    // cada test lo pisa si necesita otro nivel.
    getDocMock.mockResolvedValue({ exists: () => true, data: () => fichaBase() } as never);
    TestBed.configureTestingModule({
      providers: [PointsService, { provide: Firestore, useValue: {} }],
    });
    service = TestBed.inject(PointsService);
  });

  describe('validaciones de entrada', () => {
    it('rechaza una compra con monto inválido, sin tocar Firestore', async () => {
      await expect(service.registrarCompra('socio-1', 0, 'op-1')).rejects.toThrow(
        'El monto de la compra debe ser mayor a cero.',
      );
      await expect(service.registrarCompra('socio-1', -500, 'op-1')).rejects.toThrow();
      await expect(service.registrarCompra('socio-1', NaN, 'op-1')).rejects.toThrow();
      expect(runTransactionMock).not.toHaveBeenCalled();
    });

    it('rechaza un ajuste que no sea entero distinto de cero, sin tocar Firestore', async () => {
      await expect(service.ajustar('socio-1', 0, 'motivo', 'op-1')).rejects.toThrow(
        'El ajuste debe ser un número entero distinto de cero.',
      );
      await expect(service.ajustar('socio-1', 1.5, 'motivo', 'op-1')).rejects.toThrow();
      expect(runTransactionMock).not.toHaveBeenCalled();
    });
  });

  describe('ajustar', () => {
    it('sube de nivel cuando el ajuste cruza el umbral de Silver (50.000)', async () => {
      const socio = fichaBase({ puntosDisponibles: 100, puntosVigentes: 46_000, puntosHistoricos: 46_000 });
      getDocMock.mockResolvedValue({ exists: () => true, data: () => socio } as never);
      // sumarPuntosVigentes recalcula sumando las transacciones de la ventana de vigencia,
      // no lee el campo puntosVigentes de la ficha — simulamos esas transacciones acá.
      getDocsMock.mockResolvedValue({
        docs: [{ data: () => ({ puntos: 46_000 }) }],
      } as unknown as Awaited<ReturnType<typeof getDocs>>);
      let actualizacion: Record<string, unknown> | undefined;
      let movimiento: Record<string, unknown> | undefined;

      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => true, data: () => socio }),
          update: vi.fn((_ref: unknown, patch: Record<string, unknown>) => {
            actualizacion = patch;
          }),
          set: vi.fn((_ref: unknown, datos: Record<string, unknown>) => {
            movimiento = datos;
          }),
        };
        return callback(tx as never);
      });

      await service.ajustar('socio-1', 5_000, 'Ajuste manual', 'op-1');

      expect(actualizacion).toMatchObject({
        puntosDisponibles: 5_100,
        puntosVigentes: 51_000,
        tier: 'silver',
      });
      // El movimiento se escribe con tx.set DENTRO de la misma transacción, no con addDoc
      // aparte — así un fallo a mitad de camino nunca deja puntos acreditados sin su
      // movimiento en el libro contable.
      expect(movimiento).toMatchObject({ tipo: 'ajuste', puntos: 5_000, uid: 'socio-1' });
    });

    it('a un socio Gold le mide la ventana de vigencia en 3 meses, no en 6', async () => {
      const socio = fichaBase({ tier: 'gold', puntosDisponibles: 100, puntosVigentes: 300_000 });
      getDocMock.mockResolvedValue({ exists: () => true, data: () => socio } as never);
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => true, data: () => socio }),
          update: vi.fn(),
          set: vi.fn(),
        };
        return callback(tx as never);
      });

      await service.ajustar('socio-1', 1_000, 'Ajuste manual', 'op-1');

      const filtroFecha = whereMock.mock.calls.find((call) => call[0] === 'fecha');
      const inicioUsado = new Date(filtroFecha![2] as string);
      const haceTresMeses = new Date();
      haceTresMeses.setMonth(haceTresMeses.getMonth() - 3);

      // No exigimos el día exacto (el test puede correr en cualquier momento del mes),
      // alcanza con que esté cerca de "hace 3 meses" y lejos de "hace 6".
      const diffDias = Math.abs(inicioUsado.getTime() - haceTresMeses.getTime()) / 86_400_000;
      expect(diffDias).toBeLessThan(2);
    });

    it('no deja que un ajuste negativo deje el saldo disponible por debajo de cero', async () => {
      const socio = fichaBase({ puntosDisponibles: 100 });
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = { get: vi.fn().mockResolvedValue({ exists: () => true, data: () => socio }) };
        return callback(tx as never);
      });

      await expect(service.ajustar('socio-1', -500, 'motivo', 'op-1')).rejects.toThrow(
        'El socio no tiene puntos suficientes para ese ajuste.',
      );
    });
  });

  describe('registrarCompra', () => {
    it('acredita puntos y créditos por igual, deja el movimiento y sube de nivel si corresponde', async () => {
      const socio = fichaBase({ puntosDisponibles: 1_000, puntosVigentes: 46_000, puntosHistoricos: 46_000 });
      getDocMock.mockResolvedValue({ exists: () => true, data: () => socio } as never);
      getDocsMock.mockResolvedValue({
        docs: [{ data: () => ({ puntos: 46_000 }) }],
      } as unknown as Awaited<ReturnType<typeof getDocs>>);

      let actualizacion: Record<string, unknown> | undefined;
      let movimiento: Record<string, unknown> | undefined;
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => true, data: () => socio }),
          update: vi.fn((_ref: unknown, patch: Record<string, unknown>) => {
            actualizacion = patch;
          }),
          set: vi.fn((_ref: unknown, datos: Record<string, unknown>) => {
            movimiento = datos;
          }),
        };
        return callback(tx as never);
      });

      // $50.000 = 5.000 puntos, que sumados a los 46.000 vigentes cruzan Silver (50.000).
      const resultado = await service.registrarCompra('socio-1', 50_000, 'op-1');

      expect(resultado).toMatchObject({
        puntosOtorgados: 5_000,
        puntosDisponibles: 6_000,
        tierAnterior: 'cobre',
        tierNuevo: 'silver',
        subioDeNivel: true,
      });
      expect(actualizacion).toMatchObject({
        puntosDisponibles: 6_000,
        puntosHistoricos: 51_000,
        puntosVigentes: 51_000,
        tier: 'silver',
      });
      // El movimiento se escribe con tx.set DENTRO de la misma transacción — mismo motivo
      // que en ajustar(): que nunca quede un crédito sin su registro en el libro contable.
      expect(movimiento).toMatchObject({ uid: 'socio-1', tipo: 'compra', monto: 50_000, puntos: 5_000 });
    });

    it('no sube de nivel si los puntos no alcanzan el próximo umbral', async () => {
      const socio = fichaBase({ tier: 'silver', puntosDisponibles: 0, puntosVigentes: 50_000 });
      getDocMock.mockResolvedValue({ exists: () => true, data: () => socio } as never);
      getDocsMock.mockResolvedValue({
        docs: [{ data: () => ({ puntos: 50_000 }) }],
      } as unknown as Awaited<ReturnType<typeof getDocs>>);
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => true, data: () => socio }),
          update: vi.fn(),
          set: vi.fn(),
        };
        return callback(tx as never);
      });

      const resultado = await service.registrarCompra('socio-1', 1_000, 'op-1');

      expect(resultado.subioDeNivel).toBe(false);
      expect(resultado.tierNuevo).toBe('silver');
    });
  });

  describe('movimientosDesde', () => {
    // Bug que este test evita reintroducir: Métricas necesita TODOS los movimientos de un
    // período (para no subestimar la facturación real si un mes activo supera un límite
    // fijo de documentos) — filtra por `where('fecha', '>=', ...)`, no por un `limit` chico
    // pensado como si fuera "los últimos N movimientos" (eso es `movimientosRecientes`, un
    // método distinto, a propósito).
    it('filtra por fecha (where fecha >= desde), no por una cantidad fija de documentos', async () => {
      getDocsMock.mockResolvedValue({
        docs: [{ id: 'tx-1', data: () => ({ tipo: 'compra', monto: 500, fecha: '2026-05-01T00:00:00.000Z' }) }],
      } as unknown as Awaited<ReturnType<typeof getDocs>>);

      const desde = new Date('2026-01-01T00:00:00.000Z');
      const resultado = await service.movimientosDesde(desde);

      expect(whereMock).toHaveBeenCalledWith('fecha', '>=', desde.toISOString());
      expect(resultado).toEqual([{ id: 'tx-1', tipo: 'compra', monto: 500, fecha: '2026-05-01T00:00:00.000Z' }]);
    });
  });
});
