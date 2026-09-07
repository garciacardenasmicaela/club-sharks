import { TestBed } from '@angular/core/testing';
import { deleteApp, getApp, initializeApp } from '@angular/fire/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  sendPasswordResetEmail,
  signOut,
} from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { AltaEnCajaData, UserService } from './user.service';
import { AuthService } from './auth.service';

// onAuthStateChanged se deja pasar (no dispara el callback en el test: alcanza con que no
// explote), así el constructor de AuthService no necesita una sesión de Firebase real.
// Auth/Functions van acá también (aunque sean solo tokens de DI, nunca llamados como
// función) porque este mock reemplaza el módulo entero: si no los exportamos nosotros,
// `import { Auth } from '@angular/fire/auth'` más abajo en este mismo archivo (para el
// `provide: Auth`) se queda sin nada que importar.
//
// getAuth también va acá, no solo en un mock aparte para altaEnCaja: ese método importa
// `@angular/fire/auth` de forma dinámica (`await import(...)`), pero vi.mock reemplaza el
// módulo entero sin importar si el import es estático o dinámico, así que un solo mock le
// sirve a los dos.
vi.mock('@angular/fire/auth', () => ({
  Auth: class {},
  onAuthStateChanged: vi.fn(() => () => undefined),
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  getAuth: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  verifyBeforeUpdateEmail: vi.fn(),
}));

// altaEnCaja también importa `@angular/fire/app` de forma dinámica, para la instancia
// secundaria que evita expulsar al operador cuando se crea la cuenta del socio nuevo.
vi.mock('@angular/fire/app', () => ({
  initializeApp: vi.fn(),
  deleteApp: vi.fn(),
  getApp: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const createUserMock = vi.mocked(createUserWithEmailAndPassword);
const deleteUserMock = vi.mocked(deleteUser);
const getAuthMock = vi.mocked(getAuth);
const signOutMock = vi.mocked(signOut);
const sendPasswordResetEmailMock = vi.mocked(sendPasswordResetEmail);
const httpsCallableMock = vi.mocked(httpsCallable);
const initializeAppMock = vi.mocked(initializeApp);
const deleteAppMock = vi.mocked(deleteApp);
const getAppMock = vi.mocked(getApp);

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

function datosAltaEnCaja(overrides: Partial<AltaEnCajaData> = {}): AltaEnCajaData {
  return {
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'Ana@Test.com',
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

    // Setup por defecto de la app secundaria que usa altaEnCaja — cada test de ese describe
    // pisa lo que necesite (createUserMock, crearFichaMock) sin tener que repetir esto.
    getAppMock.mockReturnValue({ options: {} } as never);
    initializeAppMock.mockReturnValue({ name: 'alta-caja' } as never);
    deleteAppMock.mockResolvedValue(undefined);
    getAuthMock.mockReturnValue({} as never);
    sendPasswordResetEmailMock.mockResolvedValue(undefined);
    signOutMock.mockResolvedValue(undefined);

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

  describe('altaEnCaja', () => {
    it('crea la cuenta en una app secundaria, la ficha, y manda los dos correos', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      const ficha = fichaBase({ uid: 'socio-nuevo', altaEnCaja: true });
      crearFichaMock.mockResolvedValue(ficha);

      const resultado = await service.altaEnCaja(datosAltaEnCaja({ email: '  Nueva@Test.com  ' }));

      expect(createUserMock).toHaveBeenCalledWith(expect.anything(), 'nueva@test.com', expect.any(String));
      // Bug real: crypto.randomUUID() (hex en minúscula + guiones) nunca tiene una
      // mayúscula, así que con la política de contraseña del proyecto exigiendo al menos
      // una, CADA alta en caja fallaba con "password-does-not-meet-requirements" sin
      // excepción — expect.any(String) de la línea de arriba no lo detectaba.
      const passwordUsada = createUserMock.mock.calls[0][2] as string;
      expect(passwordUsada.length).toBeGreaterThanOrEqual(6);
      expect(passwordUsada).toMatch(/[A-Z]/);
      expect(passwordUsada).toMatch(/[a-z]/);
      expect(passwordUsada).toMatch(/[0-9]/);
      expect(crearFichaMock).toHaveBeenCalledWith('socio-nuevo', expect.objectContaining({ nombre: 'Ana' }), {
        altaEnCaja: true,
      });
      expect(signOutMock).toHaveBeenCalled();
      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'enviarCodigoVerificacion');
      expect(sendPasswordResetEmailMock).toHaveBeenCalledWith(expect.anything(), 'nueva@test.com');
      expect(deleteAppMock).toHaveBeenCalled();
      expect(resultado).toBe(ficha);
    });

    it('si falla crear la ficha, borra la credencial huérfana de la app secundaria', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      crearFichaMock.mockRejectedValue(new Error('Ese DNI ya está registrado en el club.'));
      deleteUserMock.mockResolvedValue(undefined);

      await expect(service.altaEnCaja(datosAltaEnCaja())).rejects.toThrow(
        'Ese DNI ya está registrado en el club.',
      );

      expect(deleteUserMock).toHaveBeenCalledWith({ uid: 'socio-nuevo' });
      // La app secundaria se borra igual, haya salido bien o mal el alta.
      expect(deleteAppMock).toHaveBeenCalled();
    });

    it('si además falla borrar la credencial huérfana, igual propaga el error original de la ficha', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      crearFichaMock.mockRejectedValue(new Error('Ese DNI ya está registrado en el club.'));
      deleteUserMock.mockRejectedValue(new Error('la credencial ya no existe'));

      await expect(service.altaEnCaja(datosAltaEnCaja())).rejects.toThrow(
        'Ese DNI ya está registrado en el club.',
      );
      expect(deleteAppMock).toHaveBeenCalled();
    });

    it('si fallan los correos de verificación o de contraseña, el alta igual se completa', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      const ficha = fichaBase({ uid: 'socio-nuevo', altaEnCaja: true });
      crearFichaMock.mockResolvedValue(ficha);
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(new Error('Resend caído')) as never);
      sendPasswordResetEmailMock.mockRejectedValue(new Error('Resend caído'));

      await expect(service.altaEnCaja(datosAltaEnCaja())).resolves.toBe(ficha);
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
