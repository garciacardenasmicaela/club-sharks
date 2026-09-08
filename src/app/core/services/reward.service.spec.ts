import { TestBed } from '@angular/core/testing';
import { addDoc, doc, Firestore, getDocs, orderBy, updateDoc } from '@angular/fire/firestore';
import { deleteObject, getDownloadURL, Storage, uploadBytes } from '@angular/fire/storage';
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

// La foto vive en Storage, no en Firestore: se mockea aparte para no depender de un
// bucket real en los tests, igual que ya se hace con Firestore acá arriba.
vi.mock('@angular/fire/storage', () => ({
  Storage: class {},
  ref: vi.fn((_storage, path) => ({ path })),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}));

const getDocsMock = vi.mocked(getDocs);
const addDocMock = vi.mocked(addDoc);
const orderByMock = vi.mocked(orderBy);
const updateDocMock = vi.mocked(updateDoc);
const docMock = vi.mocked(doc);
const uploadBytesMock = vi.mocked(uploadBytes);
const getDownloadURLMock = vi.mocked(getDownloadURL);
const deleteObjectMock = vi.mocked(deleteObject);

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
      providers: [RewardService, { provide: Firestore, useValue: {} }, { provide: Storage, useValue: {} }],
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
    it('sube el archivo al path del premio y guarda la URL en el documento', async () => {
      uploadBytesMock.mockResolvedValue(undefined as never);
      getDownloadURLMock.mockResolvedValue('https://ejemplo.com/foto.jpg');
      updateDocMock.mockResolvedValue(undefined);
      const archivo = new File(['contenido'], 'foto.jpg', { type: 'image/jpeg' });

      const url = await service.subirFoto('1', archivo);

      expect(uploadBytesMock).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'premios/1' }),
        archivo,
        { contentType: 'image/jpeg' },
      );
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'rewards', '1');
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: 'https://ejemplo.com/foto.jpg' });
      expect(url).toBe('https://ejemplo.com/foto.jpg');
    });
  });

  describe('borrarFoto', () => {
    it('borra el archivo y limpia el campo en el documento', async () => {
      deleteObjectMock.mockResolvedValue(undefined);
      updateDocMock.mockResolvedValue(undefined);

      await service.borrarFoto('1');

      expect(deleteObjectMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'premios/1' }));
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: null });
    });

    it('si el premio nunca tuvo foto, igual limpia el campo sin romperse', async () => {
      deleteObjectMock.mockRejectedValue({ code: 'storage/object-not-found' });
      updateDocMock.mockResolvedValue(undefined);

      await expect(service.borrarFoto('1')).resolves.toBeUndefined();
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: null });
    });

    it('un error real de Storage se propaga, en vez de tratarse como "no había foto"', async () => {
      deleteObjectMock.mockRejectedValue({ code: 'storage/unauthorized' });

      await expect(service.borrarFoto('1')).rejects.toEqual({ code: 'storage/unauthorized' });
      expect(updateDocMock).not.toHaveBeenCalled();
    });
  });

  describe('eliminar', () => {
    it('borra el documento y, en lo posible, la foto en Storage', async () => {
      deleteObjectMock.mockResolvedValue(undefined);

      await service.eliminar('1');

      expect(deleteObjectMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'premios/1' }));
    });

    it('si la limpieza de la foto falla, el premio ya borrado no vuelve a fallar por eso', async () => {
      deleteObjectMock.mockRejectedValue(new Error('lo que sea'));

      await expect(service.eliminar('1')).resolves.toBeUndefined();
    });
  });
});
