import { TestBed } from '@angular/core/testing';
import { addDoc, Firestore, getDocs, orderBy } from '@angular/fire/firestore';
import { Reward } from '../models/reward.model';
import { RewardService } from './reward.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  addDoc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
}));

const getDocsMock = vi.mocked(getDocs);
const addDocMock = vi.mocked(addDoc);
const orderByMock = vi.mocked(orderBy);

function premio(id: string, overrides: Partial<Reward> = {}): Reward {
  return {
    id,
    nombre: 'Premio ' + id,
    descripcion: 'Descripción',
    costoPuntos: 500,
    stock: null,
    activo: true,
    ...overrides,
  };
}

function snapshotDe(premios: Reward[]) {
  return {
    docs: premios.map(({ id, ...resto }) => ({ id, data: () => resto })),
  } as never;
}

describe('RewardService', () => {
  let service: RewardService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [RewardService, { provide: Firestore, useValue: {} }],
    });
    service = TestBed.inject(RewardService);
  });

  describe('listar', () => {
    it('sin filtro, devuelve todo el catálogo tal cual', async () => {
      getDocsMock.mockResolvedValue(
        snapshotDe([premio('1', { activo: false }), premio('2', { stock: 0 })]),
      );
      const resultado = await service.listar();
      expect(resultado.map((p) => p.id)).toEqual(['1', '2']);
    });

    it('ordena por costo en créditos, no por un número a mano', async () => {
      getDocsMock.mockResolvedValue(snapshotDe([]));
      await service.listar();
      expect(orderByMock).toHaveBeenCalledWith('costoPuntos', 'asc');
    });

    it('con soloActivos, saca los inactivos y los que están sin stock', async () => {
      getDocsMock.mockResolvedValue(
        snapshotDe([
          premio('activo-stock-ilimitado', { activo: true, stock: null }),
          premio('activo-con-stock', { activo: true, stock: 3 }),
          premio('activo-sin-stock', { activo: true, stock: 0 }),
          premio('inactivo', { activo: false, stock: 10 }),
        ]),
      );

      const resultado = await service.listar(true);

      expect(resultado.map((p) => p.id)).toEqual(['activo-stock-ilimitado', 'activo-con-stock']);
    });
  });

  describe('sembrarSugeridos', () => {
    it('no carga nada si el catálogo ya tiene premios', async () => {
      getDocsMock.mockResolvedValue(snapshotDe([premio('1')]));
      const cargados = await service.sembrarSugeridos();

      expect(cargados).toBe(0);
      expect(addDocMock).not.toHaveBeenCalled();
    });

    it('carga el catálogo sugerido si está vacío', async () => {
      getDocsMock.mockResolvedValue(snapshotDe([]));
      addDocMock.mockResolvedValue({ id: 'nuevo' } as never);

      const cargados = await service.sembrarSugeridos();

      expect(cargados).toBeGreaterThan(0);
      expect(addDocMock).toHaveBeenCalledTimes(cargados);
    });
  });
});
