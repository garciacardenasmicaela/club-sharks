import { TestBed } from '@angular/core/testing';
import { Firestore, doc, getDoc, getDocs, runTransaction } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Coupon } from '../models/coupon.model';
import { CouponService } from './coupon.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  query: vi.fn((col) => col),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  runTransaction: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const docMock = vi.mocked(doc);
const getDocMock = vi.mocked(getDoc);
const getDocsMock = vi.mocked(getDocs);
const runTransactionMock = vi.mocked(runTransaction);
const httpsCallableMock = vi.mocked(httpsCallable);

function cuponBase(overrides: Partial<Coupon> = {}): Coupon {
  return {
    codigo: 'SHARK-AB12',
    uid: 'socio-1',
    socioNombre: 'Ana Test',
    tipo: 'premio',
    rewardId: 'reward-1',
    rewardNombre: 'Botella',
    costoPuntos: 500,
    descuentoPorcentaje: null,
    estado: 'disponible',
    creadoEn: '2026-01-01T00:00:00.000Z',
    vencimiento: '2099-01-01T00:00:00.000Z',
    usadoEn: null,
    usadoPorUid: null,
    ...overrides,
  };
}

describe('CouponService', () => {
  let service: CouponService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        CouponService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
      ],
    });
    service = TestBed.inject(CouponService);
  });

  describe('canjear', () => {
    it('llama a la Cloud Function canjearPremio con el id del premio', async () => {
      const cupon = cuponBase();
      const fn = vi.fn().mockResolvedValue({ data: cupon });
      httpsCallableMock.mockReturnValue(fn as never);

      const resultado = await service.canjear(
        { uid: 'socio-1' } as never,
        { id: 'reward-1' } as never,
      );

      expect(fn).toHaveBeenCalledWith({ rewardId: 'reward-1' });
      expect(resultado).toBe(cupon);
    });
  });

  describe('normalización de código (vía buscarPorCodigo)', () => {
    it('recorta espacios, pasa a mayúsculas y agrega el prefijo SHARK- si falta', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      await service.buscarPorCodigo('  ab12  ');
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'coupons', 'SHARK-AB12');
    });

    it('no duplica el prefijo si ya lo tiene', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      await service.buscarPorCodigo('shark-ab12');
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'coupons', 'SHARK-AB12');
    });

    it('no duplica el prefijo si lo dictaron sin el guión (ej. "SHARK89X2")', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      await service.buscarPorCodigo('SHARK89X2');
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'coupons', 'SHARK-89X2');
    });

    it('tampoco lo duplica si escriben "shark" en minúscula pegado al código', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      await service.buscarPorCodigo('shark89x2');
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'coupons', 'SHARK-89X2');
    });
  });

  describe('quemar', () => {
    function transaccionCon(cupon: Coupon | null) {
      const update = vi.fn();
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => cupon !== null, data: () => cupon }),
          update,
        };
        return callback(tx as never);
      });
      return update;
    }

    it('marca el cupón como usado y devuelve quién y cuándo', async () => {
      const cupon = cuponBase();
      const update = transaccionCon(cupon);

      const resultado = await service.quemar('SHARK-AB12', 'operador-1');

      expect(resultado.estado).toBe('usado');
      expect(resultado.usadoPorUid).toBe('operador-1');
      expect(update).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ estado: 'usado', usadoPorUid: 'operador-1' }),
      );
    });

    it('rechaza un código que no existe', async () => {
      transaccionCon(null);
      await expect(service.quemar('SHARK-XXXX', 'operador-1')).rejects.toThrow('El código no existe.');
    });

    it('rechaza un cupón ya usado', async () => {
      transaccionCon(cuponBase({ estado: 'usado' }));
      await expect(service.quemar('SHARK-AB12', 'operador-1')).rejects.toThrow(
        'Ese cupón ya fue utilizado.',
      );
    });

    it('rechaza un cupón vencido por fecha, y de paso lo marca vencido en la base', async () => {
      const update = transaccionCon(cuponBase({ vencimiento: '2020-01-01T00:00:00.000Z' }));
      await expect(service.quemar('SHARK-AB12', 'operador-1')).rejects.toThrow(
        'Ese cupón está vencido.',
      );
      expect(update).toHaveBeenCalledWith(expect.anything(), { estado: 'vencido' });
    });
  });

  describe('misCupones', () => {
    it('muestra como vencido un cupón disponible cuya fecha ya pasó, sin escribirlo en la base', async () => {
      const vencidoSinMarcar = cuponBase({ estado: 'disponible', vencimiento: '2020-01-01T00:00:00.000Z' });
      const vigente = cuponBase({ codigo: 'SHARK-CD34', estado: 'disponible', vencimiento: '2099-01-01T00:00:00.000Z' });
      getDocsMock.mockResolvedValue({
        docs: [{ data: () => vencidoSinMarcar }, { data: () => vigente }],
      } as never);

      const resultado = await service.misCupones('socio-1');

      expect(resultado[0].estado).toBe('vencido');
      expect(resultado[1].estado).toBe('disponible');
      expect(runTransactionMock).not.toHaveBeenCalled();
    });

    it('no toca un cupón ya usado aunque esté vencido por fecha', async () => {
      const usado = cuponBase({ estado: 'usado', vencimiento: '2020-01-01T00:00:00.000Z' });
      getDocsMock.mockResolvedValue({ docs: [{ data: () => usado }] } as never);

      const [resultado] = await service.misCupones('socio-1');
      expect(resultado.estado).toBe('usado');
    });
  });
});
