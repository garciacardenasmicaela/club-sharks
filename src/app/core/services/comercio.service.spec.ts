import { TestBed } from '@angular/core/testing';
import { addDoc, deleteDoc, doc, Firestore, getDocs, orderBy, updateDoc } from '@angular/fire/firestore';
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

const getDocsMock = vi.mocked(getDocs);
const addDocMock = vi.mocked(addDoc);
const updateDocMock = vi.mocked(updateDoc);
const deleteDocMock = vi.mocked(deleteDoc);
const docMock = vi.mocked(doc);
const orderByMock = vi.mocked(orderBy);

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
      providers: [ComercioService, { provide: Firestore, useValue: {} }],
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
  });
});
