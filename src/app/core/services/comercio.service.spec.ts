import { TestBed } from '@angular/core/testing';
import { addDoc, deleteDoc, doc, Firestore, getDocs, orderBy, updateDoc } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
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

// La foto se sube/borra en una Cloud Function, no directo a Storage desde acá (ver el
// comentario largo en storage.rules sobre por qué) — se mockea igual que cualquier otra
// Cloud Function llamada desde un servicio (ver coupon.service.spec.ts).
vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const getDocsMock = vi.mocked(getDocs);
const addDocMock = vi.mocked(addDoc);
const updateDocMock = vi.mocked(updateDoc);
const deleteDocMock = vi.mocked(deleteDoc);
const docMock = vi.mocked(doc);
const orderByMock = vi.mocked(orderBy);
const httpsCallableMock = vi.mocked(httpsCallable);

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
      providers: [ComercioService, { provide: Firestore, useValue: {} }, { provide: Functions, useValue: {} }],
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
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.eliminar('1');

      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'comercios', '1');
      expect(deleteDocMock).toHaveBeenCalled();
    });

    it('también borra, en lo posible, la foto (vía la Cloud Function "borrarFoto")', async () => {
      deleteDocMock.mockResolvedValue(undefined);
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.eliminar('1');

      expect(fn).toHaveBeenCalledWith({ coleccion: 'comercios', id: '1' });
    });

    it('si la limpieza de la foto falla, el comercio ya borrado no vuelve a fallar por eso', async () => {
      deleteDocMock.mockResolvedValue(undefined);
      const fn = vi.fn().mockRejectedValue(new Error('lo que sea'));
      httpsCallableMock.mockReturnValue(fn as never);

      await expect(service.eliminar('1')).resolves.toBeUndefined();
    });
  });

  describe('subirFoto', () => {
    it('manda el archivo en base64 a la Cloud Function "subirFoto" y devuelve la URL', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { fotoUrl: 'https://ejemplo.com/foto.jpg' } });
      httpsCallableMock.mockReturnValue(fn as never);
      const archivo = new File(['contenido'], 'foto.jpg', { type: 'image/jpeg' });

      const url = await service.subirFoto('1', archivo);

      expect(fn).toHaveBeenCalledWith({
        coleccion: 'comercios',
        id: '1',
        contenidoBase64: expect.any(String),
        contentType: 'image/jpeg',
      });
      expect(url).toBe('https://ejemplo.com/foto.jpg');
    });
  });

  describe('borrarFoto', () => {
    it('llama a la Cloud Function "borrarFoto" con la colección y el id del comercio', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.borrarFoto('1');

      expect(fn).toHaveBeenCalledWith({ coleccion: 'comercios', id: '1' });
    });
  });
});
