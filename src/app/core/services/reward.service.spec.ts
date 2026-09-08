import { TestBed } from '@angular/core/testing';
import { addDoc, Firestore, getDocs, orderBy } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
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

// La foto se sube/borra en una Cloud Function, no directo a Storage desde acá (ver el
// comentario largo en storage.rules sobre por qué) — se mockea igual que cualquier otra
// Cloud Function llamada desde un servicio (ver coupon.service.spec.ts).
vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const getDocsMock = vi.mocked(getDocs);
const addDocMock = vi.mocked(addDoc);
const orderByMock = vi.mocked(orderBy);
const httpsCallableMock = vi.mocked(httpsCallable);

function premio(id: string, overrides: Partial<Reward> = {}): Reward {
  return {
    id,
    nombre: 'Premio ' + id,
    descripcion: 'Descripción',
    costoPuntos: 500,
    stock: null,
    activo: true,
    fotoUrl: null,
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
      providers: [RewardService, { provide: Firestore, useValue: {} }, { provide: Functions, useValue: {} }],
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

  describe('subirFoto', () => {
    it('manda el archivo en base64 a la Cloud Function "subirFoto" y devuelve la URL', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { fotoUrl: 'https://ejemplo.com/foto.jpg' } });
      httpsCallableMock.mockReturnValue(fn as never);
      const archivo = new File(['contenido'], 'foto.jpg', { type: 'image/jpeg' });

      const url = await service.subirFoto('1', archivo);

      expect(fn).toHaveBeenCalledWith({
        coleccion: 'premios',
        id: '1',
        contenidoBase64: expect.any(String),
        contentType: 'image/jpeg',
      });
      expect(url).toBe('https://ejemplo.com/foto.jpg');
    });
  });

  describe('borrarFoto', () => {
    it('llama a la Cloud Function "borrarFoto" con la colección y el id del premio', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.borrarFoto('1');

      expect(fn).toHaveBeenCalledWith({ coleccion: 'premios', id: '1' });
    });

    it('un error de la función se propaga tal cual', async () => {
      const fn = vi.fn().mockRejectedValue({ code: 'permission-denied' });
      httpsCallableMock.mockReturnValue(fn as never);

      await expect(service.borrarFoto('1')).rejects.toEqual({ code: 'permission-denied' });
    });
  });

  describe('eliminar', () => {
    it('borra el documento y, en lo posible, la foto (vía la Cloud Function "borrarFoto")', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.eliminar('1');

      expect(fn).toHaveBeenCalledWith({ coleccion: 'premios', id: '1' });
    });

    it('si la limpieza de la foto falla, el premio ya borrado no vuelve a fallar por eso', async () => {
      const fn = vi.fn().mockRejectedValue(new Error('lo que sea'));
      httpsCallableMock.mockReturnValue(fn as never);

      await expect(service.eliminar('1')).resolves.toBeUndefined();
    });
  });
});
