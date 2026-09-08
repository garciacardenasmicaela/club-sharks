import { TestBed } from '@angular/core/testing';
import { addDoc, deleteDoc, doc, Firestore, getDocs, orderBy, updateDoc } from '@angular/fire/firestore';
import { deleteObject, getDownloadURL, Storage, uploadBytes } from '@angular/fire/storage';
import { Comercio } from '../models/comercio.model';
import { ComercioService } from './comercio.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  addDoc: vi.fn(),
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
const updateDocMock = vi.mocked(updateDoc);
const deleteDocMock = vi.mocked(deleteDoc);
const docMock = vi.mocked(doc);
const orderByMock = vi.mocked(orderBy);
const uploadBytesMock = vi.mocked(uploadBytes);
const getDownloadURLMock = vi.mocked(getDownloadURL);
const deleteObjectMock = vi.mocked(deleteObject);

function comercio(id: string, overrides: Partial<Comercio> = {}): Comercio {
  return {
    id,
    nombre: 'Comercio ' + id,
    categoria: 'gimnasio',
    descripcion: 'Descripción',
    beneficio: '15% OFF',
    direccion: 'Calle 123',
    contacto: '3815551234',
    activo: true,
    fotoUrl: null,
    ...overrides,
  };
}

function snapshotDe(comercios: Comercio[]) {
  return {
    docs: comercios.map(({ id, ...resto }) => ({ id, data: () => resto })),
  } as never;
}

describe('ComercioService', () => {
  let service: ComercioService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [ComercioService, { provide: Firestore, useValue: {} }, { provide: Storage, useValue: {} }],
    });
    service = TestBed.inject(ComercioService);
  });

  describe('listar', () => {
    it('sin filtro, devuelve todos los comercios tal cual', async () => {
      getDocsMock.mockResolvedValue(
        snapshotDe([comercio('1', { activo: false }), comercio('2', { activo: true })]),
      );
      const resultado = await service.listar();
      expect(resultado.map((c) => c.id)).toEqual(['1', '2']);
    });

    it('ordena alfabéticamente por nombre, no por un número a mano', async () => {
      getDocsMock.mockResolvedValue(snapshotDe([]));
      await service.listar();
      expect(orderByMock).toHaveBeenCalledWith('nombre', 'asc');
    });

    it('con soloActivos, saca los inactivos', async () => {
      getDocsMock.mockResolvedValue(
        snapshotDe([
          comercio('activo-1', { activo: true }),
          comercio('inactivo', { activo: false }),
          comercio('activo-2', { activo: true }),
        ]),
      );

      const resultado = await service.listar(true);

      expect(resultado.map((c) => c.id)).toEqual(['activo-1', 'activo-2']);
    });
  });

  describe('crear', () => {
    it('agrega el comercio y devuelve el id generado', async () => {
      addDocMock.mockResolvedValue({ id: 'nuevo-id' } as never);
      const { id, ...datos } = comercio('sin-usar');

      const resultado = await service.crear(datos);

      expect(addDocMock).toHaveBeenCalledWith(expect.anything(), datos);
      expect(resultado).toBe('nuevo-id');
      expect(id).toBe('sin-usar');
    });
  });

  describe('actualizar', () => {
    it('actualiza el comercio con el patch dado', async () => {
      updateDocMock.mockResolvedValue(undefined);

      await service.actualizar('1', { activo: false });

      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'comercios', '1');
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { activo: false });
    });
  });

  describe('eliminar', () => {
    it('borra el comercio', async () => {
      deleteDocMock.mockResolvedValue(undefined);

      await service.eliminar('1');

      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'comercios', '1');
      expect(deleteDocMock).toHaveBeenCalled();
    });

    it('también borra, en lo posible, la foto en Storage', async () => {
      deleteDocMock.mockResolvedValue(undefined);
      deleteObjectMock.mockResolvedValue(undefined);

      await service.eliminar('1');

      expect(deleteObjectMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'comercios/1' }));
    });

    it('si la limpieza de la foto falla, el comercio ya borrado no vuelve a fallar por eso', async () => {
      deleteDocMock.mockResolvedValue(undefined);
      deleteObjectMock.mockRejectedValue(new Error('lo que sea'));

      await expect(service.eliminar('1')).resolves.toBeUndefined();
    });
  });

  describe('subirFoto', () => {
    it('sube el archivo al path del comercio y guarda la URL en el documento', async () => {
      uploadBytesMock.mockResolvedValue(undefined as never);
      getDownloadURLMock.mockResolvedValue('https://ejemplo.com/foto.jpg');
      updateDocMock.mockResolvedValue(undefined);
      const archivo = new File(['contenido'], 'foto.jpg', { type: 'image/jpeg' });

      const url = await service.subirFoto('1', archivo);

      expect(uploadBytesMock).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'comercios/1' }),
        archivo,
        { contentType: 'image/jpeg' },
      );
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'comercios', '1');
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: 'https://ejemplo.com/foto.jpg' });
      expect(url).toBe('https://ejemplo.com/foto.jpg');
    });
  });

  describe('borrarFoto', () => {
    it('borra el archivo y limpia el campo en el documento', async () => {
      deleteObjectMock.mockResolvedValue(undefined);
      updateDocMock.mockResolvedValue(undefined);

      await service.borrarFoto('1');

      expect(deleteObjectMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'comercios/1' }));
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: null });
    });

    it('si el comercio nunca tuvo foto, igual limpia el campo sin romperse', async () => {
      deleteObjectMock.mockRejectedValue({ code: 'storage/object-not-found' });
      updateDocMock.mockResolvedValue(undefined);

      await expect(service.borrarFoto('1')).resolves.toBeUndefined();
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { fotoUrl: null });
    });
  });
});
