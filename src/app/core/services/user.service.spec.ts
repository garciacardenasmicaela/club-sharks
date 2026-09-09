import { TestBed } from '@angular/core/testing';
import { Firestore, doc, getDoc, getDocs, runTransaction, updateDoc } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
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

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const docMock = vi.mocked(doc);
const getDocMock = vi.mocked(getDoc);
const getDocsMock = vi.mocked(getDocs);
const runTransactionMock = vi.mocked(runTransaction);
const updateDocMock = vi.mocked(updateDoc);
const httpsCallableMock = vi.mocked(httpsCallable);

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
      expect(ficha.emailVerificado).toBe(false);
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

    // A pedido: un socio dado de alta en caja ya arranca verificado — el administrador
    // cargó sus datos en persona, y el correo aparte para elegir su contraseña ya prueba
    // que controla esa casilla. Quien se registra solo desde la portada sigue sin verificar
    // hasta cargar su código, como siempre (ver el test de arriba).
    it('altaEnCaja:true arranca con emailVerificado:true, sin esperar ningún código', async () => {
      runTransactionMock.mockImplementation(async (_db, callback) => {
        const tx = { get: vi.fn().mockResolvedValue({ exists: () => false }), set: vi.fn() };
        return callback(tx as never);
      });

      const ficha = await service.crearFicha('op-1', datosRegistro(), { altaEnCaja: true });
      expect(ficha.emailVerificado).toBe(true);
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

  describe('listarAdmins', () => {
    it('trae solo los usuarios con role admin', async () => {
      const unAdmin = { uid: 'admin-1', role: 'admin' } as AppUser;
      getDocsMock.mockResolvedValue({ docs: [{ data: () => unAdmin }] } as never);

      const resultado = await service.listarAdmins();

      expect(resultado).toEqual([unAdmin]);
    });
  });

  describe('alternarRolAdmin', () => {
    it('llama a la Cloud Function "alternarRolAdmin" con el uid y el rol pedido', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.alternarRolAdmin('socio-1', true);

      expect(fn).toHaveBeenCalledWith({ uid: 'socio-1', esAdmin: true });
    });

    it('propaga el error de la función tal cual (ej. si no es el admin de admins)', async () => {
      const fn = vi.fn().mockRejectedValue({ code: 'permission-denied' });
      httpsCallableMock.mockReturnValue(fn as never);

      await expect(service.alternarRolAdmin('socio-1', false)).rejects.toEqual({ code: 'permission-denied' });
    });
  });
});
