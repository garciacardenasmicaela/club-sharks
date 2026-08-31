import { TestBed } from '@angular/core/testing';
import { Auth, createUserWithEmailAndPassword, deleteUser, signOut } from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { UserService } from './user.service';
import { AuthService } from './auth.service';

// onAuthStateChanged se deja pasar (no dispara el callback en el test: alcanza con que no
// explote), así el constructor de AuthService no necesita una sesión de Firebase real.
// Auth/Functions van acá también (aunque sean solo tokens de DI, nunca llamados como
// función) porque este mock reemplaza el módulo entero: si no los exportamos nosotros,
// `import { Auth } from '@angular/fire/auth'` más abajo en este mismo archivo (para el
// `provide: Auth`) se queda sin nada que importar.
vi.mock('@angular/fire/auth', () => ({
  Auth: class {},
  onAuthStateChanged: vi.fn(() => () => undefined),
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const createUserMock = vi.mocked(createUserWithEmailAndPassword);
const deleteUserMock = vi.mocked(deleteUser);
const signOutMock = vi.mocked(signOut);
const httpsCallableMock = vi.mocked(httpsCallable);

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
    emailVerificado: false,
    ultimaCompra: null,
    creadoEn: '2026-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

function datosRegistro(overrides: Partial<RegistroData> = {}): RegistroData {
  return {
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'Ana@Test.com',
    password: 'clave123',
    ...overrides,
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let crearFichaMock: ReturnType<typeof vi.fn>;
  let obtenerMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    // El envío del código de verificación pasa por httpsCallable; que no rompa por defecto.
    httpsCallableMock.mockReturnValue(vi.fn().mockResolvedValue({ data: { ok: true } }) as never);

    crearFichaMock = vi.fn();
    obtenerMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: Auth, useValue: {} },
        { provide: Functions, useValue: {} },
        { provide: UserService, useValue: { crearFicha: crearFichaMock, obtener: obtenerMock } },
      ],
    });
    service = TestBed.inject(AuthService);
  });

  describe('registrar', () => {
    it('crea la credencial en minúsculas/sin espacios, la ficha, y deja la sesión activa', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      const ficha = fichaBase();
      crearFichaMock.mockResolvedValue(ficha);

      const resultado = await service.registrar(datosRegistro({ email: '  Ana@Test.com  ' }));

      expect(createUserMock).toHaveBeenCalledWith(expect.anything(), 'ana@test.com', 'clave123');
      expect(crearFichaMock).toHaveBeenCalledWith('socio-1', expect.objectContaining({ nombre: 'Ana' }));
      expect(resultado).toBe(ficha);
      expect(service.appUser()).toBe(ficha);
    });

    it('si falla crear la ficha (DNI repetido, etc.), borra la credencial recién creada y no deja sesión', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      const errorFicha = new Error('DNI ya registrado');
      crearFichaMock.mockRejectedValue(errorFicha);
      deleteUserMock.mockResolvedValue(undefined);

      await expect(service.registrar(datosRegistro())).rejects.toThrow('DNI ya registrado');

      expect(deleteUserMock).toHaveBeenCalledWith({ uid: 'socio-1' });
      expect(service.appUser()).toBeNull();
    });

    it('si falla borrar la credencial huérfana, igual propaga el error original de la ficha (no el de deleteUser)', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      crearFichaMock.mockRejectedValue(new Error('DNI ya registrado'));
      deleteUserMock.mockRejectedValue(new Error('la credencial ya no existe'));

      await expect(service.registrar(datosRegistro())).rejects.toThrow('DNI ya registrado');
    });

    it('si falla el envío del código de verificación, el registro igual se completa', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      const ficha = fichaBase();
      crearFichaMock.mockResolvedValue(ficha);
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(new Error('Resend caído')) as never);

      await expect(service.registrar(datosRegistro())).resolves.toBe(ficha);
      expect(service.appUser()).toBe(ficha);
    });
  });

  describe('salir', () => {
    it('cierra la sesión y limpia la ficha', async () => {
      signOutMock.mockResolvedValue(undefined);
      await service.salir();
      expect(signOutMock).toHaveBeenCalled();
      expect(service.appUser()).toBeNull();
    });
  });
});
