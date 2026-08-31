import { TestBed } from '@angular/core/testing';
import { Firestore, doc, getDoc, getDocs, runTransaction, updateDoc } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { UserService } from './user.service';

// Sin importOriginal: user.service.ts también importa de @angular/fire/functions (para
// chequearDisponibilidad/eliminar), y mezclar importOriginal de un módulo de @angular/fire
// con una importación real de otro dispara un ciclo de inicialización en el hoist de
// vi.mock. Alcanza con exportar `Firestore` (el token de DI) además de las funciones.
vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn((col) => col),
  runTransaction: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

const docMock = vi.mocked(doc);
const getDocMock = vi.mocked(getDoc);
const getDocsMock = vi.mocked(getDocs);
const runTransactionMock = vi.mocked(runTransaction);
const updateDocMock = vi.mocked(updateDoc);

function datosRegistro(overrides: Partial<RegistroData> = {}): RegistroData {
  return {
    nombre: '  Ana  ',
    apellido: '  Test  ',
    dni: '  30111222  ',
    telefono: '  111  ',
    fechaNacimiento: '1990-05-14',
    email: '  Ana@Test.com  ',
    password: 'clave123',
    ...overrides,
  };
}

describe('UserService', () => {
  let service: UserService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        UserService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
      ],
    });
    service = TestBed.inject(UserService);
  });

  describe('crearFicha', () => {
    it('recorta espacios, pasa el email a minúsculas y arranca los contadores en cero', async () => {
      let fichaGuardada: AppUser | undefined;
      let dniReservado: unknown;
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = {
          get: vi.fn().mockResolvedValue({ exists: () => false }),
          set: vi.fn((ref: { path: string }, valor: unknown) => {
            if (ref.path.startsWith('dniIndex')) dniReservado = valor;
            else fichaGuardada = valor as AppUser;
          }),
        };
        return callback(tx as never);
      });

      const ficha = await service.crearFicha('socio-1', datosRegistro());

      expect(ficha.nombre).toBe('Ana');
      expect(ficha.apellido).toBe('Test');
      expect(ficha.dni).toBe('30111222');
      expect(ficha.email).toBe('ana@test.com');
      expect(ficha.role).toBe('socio');
      expect(ficha.tier).toBe('cobre');
      expect(ficha.puntosDisponibles).toBe(0);
      expect(ficha.puntosVigentes).toBe(0);
      expect(ficha.puntosHistoricos).toBe(0);
      expect(ficha.activo).toBe(true);
      expect(ficha.altaEnCaja).toBe(false);
      expect(fichaGuardada).toEqual(ficha);
      expect(dniReservado).toEqual({ uid: 'socio-1' });
    });

    it('respeta el role y altaEnCaja pasados por opciones', async () => {
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = { get: vi.fn().mockResolvedValue({ exists: () => false }), set: vi.fn() };
        return callback(tx as never);
      });

      const ficha = await service.crearFicha('op-1', datosRegistro(), { role: 'admin', altaEnCaja: true });
      expect(ficha.role).toBe('admin');
      expect(ficha.altaEnCaja).toBe(true);
    });

    it('rechaza el alta si el DNI ya está reservado, sin crear la ficha', async () => {
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = { get: vi.fn().mockResolvedValue({ exists: () => true }), set: vi.fn() };
        return callback(tx as never);
      });

      await expect(service.crearFicha('socio-1', datosRegistro())).rejects.toThrow(
        'Ese DNI ya está registrado en el club.',
      );
    });
  });

  describe('obtener', () => {
    it('devuelve null si la ficha no existe', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      expect(await service.obtener('socio-1')).toBeNull();
    });

    it('devuelve los datos si la ficha existe', async () => {
      const ficha = { uid: 'socio-1', nombre: 'Ana' };
      getDocMock.mockResolvedValue({ exists: () => true, data: () => ficha } as never);
      expect(await service.obtener('socio-1')).toEqual(ficha);
    });
  });

  describe('actualizar', () => {
    it('llama a updateDoc con el patch tal cual', async () => {
      updateDocMock.mockResolvedValue(undefined);
      await service.actualizar('socio-1', { nombre: 'Nuevo nombre' });
      expect(updateDocMock).toHaveBeenCalledWith(expect.anything(), { nombre: 'Nuevo nombre' });
    });
  });

  describe('existeDni', () => {
    it('recorta espacios antes de consultar', async () => {
      getDocMock.mockResolvedValue({ exists: () => true } as never);
      const resultado = await service.existeDni('  30111222  ');

      expect(resultado).toBe(true);
      expect(docMock).toHaveBeenCalledWith(expect.anything(), 'dniIndex', '30111222');
    });
  });

  describe('cumpleanosDe', () => {
    function socio(overrides: Partial<AppUser>): AppUser {
      return {
        uid: 'x',
        nombre: 'X',
        apellido: 'X',
        dni: '1',
        telefono: '1',
        fechaNacimiento: '1990-01-01',
        email: 'x@x.com',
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

    it('encuentra solo a quienes cumplen años ese mes y día, sin importar el año de nacimiento', async () => {
      const cumple = socio({ uid: 'cumple', fechaNacimiento: '1990-05-14' });
      const otroDia = socio({ uid: 'otro-dia', fechaNacimiento: '1985-05-15' });
      const mismoDiaOtroMes = socio({ uid: 'otro-mes', fechaNacimiento: '2000-06-14' });
      getDocsMock.mockResolvedValue({
        docs: [cumple, otroDia, mismoDiaOtroMes].map((s) => ({ id: s.uid, data: () => s })),
      } as never);

      const resultado = await service.cumpleanosDe(new Date('2026-05-14T12:00:00.000Z'));

      expect(resultado.map((s) => s.uid)).toEqual(['cumple']);
    });

    it('no incluye a un socio inactivo aunque cumpla años ese día', async () => {
      const inactivo = socio({ uid: 'inactivo', fechaNacimiento: '1990-05-14', activo: false });
      getDocsMock.mockResolvedValue({
        docs: [{ id: inactivo.uid, data: () => inactivo }],
      } as never);

      const resultado = await service.cumpleanosDe(new Date('2026-05-14T12:00:00.000Z'));
      expect(resultado).toEqual([]);
    });
  });
});
