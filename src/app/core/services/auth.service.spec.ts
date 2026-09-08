import { TestBed } from '@angular/core/testing';
import { deleteApp, getApp, initializeApp } from '@angular/fire/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { AlertService } from './alert.service';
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
const onAuthStateChangedMock = vi.mocked(onAuthStateChanged);
const signInMock = vi.mocked(signInWithEmailAndPassword);
const signOutMock = vi.mocked(signOut);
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
    it('crea la cuenta en una app secundaria, la ficha, la marca verificada y manda el correo de contraseña', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      const ficha = fichaBase({ uid: 'socio-nuevo', altaEnCaja: true });
      crearFichaMock.mockResolvedValue(ficha);
      const marcarVerificadoFn = vi.fn().mockResolvedValue({ data: { ok: true } });
      const enviarRecuperacionFn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockImplementation((_functions, nombre) =>
        (nombre === 'marcarVerificadoAltaEnCaja' ? marcarVerificadoFn : enviarRecuperacionFn) as never,
      );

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

      // A pedido: ya no manda un código de verificación aparte — con la marca del lado del
      // servidor alcanza (ver el comentario largo en el servicio real).
      expect(httpsCallableMock).not.toHaveBeenCalledWith(expect.anything(), 'enviarCodigoVerificacion');
      expect(marcarVerificadoFn).toHaveBeenCalledWith({ uid: 'socio-nuevo' });
      expect(enviarRecuperacionFn).toHaveBeenCalledWith({ email: 'nueva@test.com', bienvenida: true });

      expect(deleteAppMock).toHaveBeenCalled();
      expect(resultado).toBe(ficha);
    });

    // Red de seguridad: si el marcado automático falla (Cloud Functions caída, por
    // ejemplo), tiene que caer a mandar el código de siempre — sin esto, un socio con la
    // ficha ya en emailVerificado:true pero Auth todavía en false quedaría viendo la
    // pantalla de "cargá tu código" sin que nadie se lo haya mandado nunca.
    it('si falla marcarVerificadoAltaEnCaja, cae a mandar el código de verificación de siempre', async () => {
      createUserMock.mockResolvedValue({ user: { uid: 'socio-nuevo' } } as never);
      const ficha = fichaBase({ uid: 'socio-nuevo', altaEnCaja: true });
      crearFichaMock.mockResolvedValue(ficha);
      const enviarCodigoFn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockImplementation((_functions, nombre) =>
        (nombre === 'marcarVerificadoAltaEnCaja'
          ? vi.fn().mockRejectedValue(new Error('Cloud Functions caída'))
          : nombre === 'enviarCodigoVerificacion'
            ? enviarCodigoFn
            : vi.fn().mockResolvedValue({ data: { ok: true } })) as never,
      );

      await expect(service.altaEnCaja(datosAltaEnCaja())).resolves.toBe(ficha);

      expect(enviarCodigoFn).toHaveBeenCalledWith({ uid: 'socio-nuevo' });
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

      await expect(service.altaEnCaja(datosAltaEnCaja())).resolves.toBe(ficha);
    });
  });

  describe('recuperarPassword', () => {
    it('pide el correo de recuperación por la Cloud Function enviarRecuperacionPassword, en minúsculas', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true } });
      httpsCallableMock.mockReturnValue(fn as never);

      await service.recuperarPassword('  Ana@Test.com  ');

      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'enviarRecuperacionPassword');
      expect(fn).toHaveBeenCalledWith({ email: 'ana@test.com' });
    });

    it('propaga el error si la Cloud Function falla (ej. no existe esa cuenta)', async () => {
      const error = Object.assign(new Error('No encontramos una cuenta con ese correo.'), {
        code: 'functions/not-found',
      });
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(error) as never);

      await expect(service.recuperarPassword('nadie@test.com')).rejects.toThrow(
        'No encontramos una cuenta con ese correo.',
      );
    });
  });

  describe('ingresar', () => {
    it('inicia sesión, registra este dispositivo y deja la ficha', async () => {
      signInMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      const ficha = fichaBase();
      obtenerMock.mockResolvedValue(ficha);

      const resultado = await service.ingresar('  Ana@Test.com  ', 'clave123');

      expect(signInMock).toHaveBeenCalledWith(expect.anything(), 'ana@test.com', 'clave123');
      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'registrarSesion');
      expect(resultado).toBe(ficha);
      expect(service.appUser()).toBe(ficha);
    });

    // Bug real que este test evita reintroducir: el límite de 2 dispositivos lo hace
    // `registrarSesion` en el servidor, pero `signInWithEmailAndPassword` YA autenticó en
    // Firebase Auth antes de llegar ahí. Si `ingresar` se limitara a propagar el error sin
    // deshacer eso, el socio quedaría con una sesión de Firebase válida (sobrevive a un
    // F5) aunque el ingreso, desde su perspectiva, haya fallado.
    it('si el servidor rechaza por el límite de 2 dispositivos, deshace el inicio de sesión (signOut) y no deja ficha', async () => {
      signInMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
      obtenerMock.mockResolvedValue(fichaBase()); // activo:true (ver fichaBase): pasa el chequeo de activo
      const error = Object.assign(new Error('Ya tenés sesión iniciada en 2 dispositivos.'), {
        code: 'functions/resource-exhausted',
      });
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(error) as never);

      await expect(service.ingresar('ana@test.com', 'clave123')).rejects.toThrow(
        'Ya tenés sesión iniciada en 2 dispositivos.',
      );

      expect(signOutMock).toHaveBeenCalled();
      expect(service.appUser()).toBeNull();
    });

    // A pedido: un socio que un admin desactivó no tiene que poder entrar. La barrera
    // principal es del lado del servidor (alternarActivoSocio deja la cuenta deshabilitada
    // en Firebase Auth, así que signInWithEmailAndPassword ya la rechaza con
    // auth/user-disabled) — esto es la red de seguridad para una ficha que haya quedado en
    // activo:false por el método viejo, antes de que existiera esa barrera.
    describe('socio desactivado (ficha.activo === false)', () => {
      it('deshace el inicio de sesión y tira un error con el cartel que tiene que ver, sin registrar el dispositivo', async () => {
        signInMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
        obtenerMock.mockResolvedValue(fichaBase({ activo: false }));

        await expect(service.ingresar('ana@test.com', 'clave123')).rejects.toThrow(
          'Tu cuenta está temporalmente desactivada. Por favor, comunicate con Club Sharks o con soporte. Muchas gracias.',
        );

        expect(signOutMock).toHaveBeenCalled();
        expect(service.appUser()).toBeNull();
        // No llega a intentar ocupar un lugar de los 2 dispositivos: ni vale la pena para
        // una cuenta que de entrada no puede usarse.
        expect(httpsCallableMock).not.toHaveBeenCalledWith(expect.anything(), 'registrarSesion');
      });

      it('un socio activo (el caso normal) sí puede entrar', async () => {
        signInMock.mockResolvedValue({ user: { uid: 'socio-1' } } as never);
        const ficha = fichaBase({ activo: true });
        obtenerMock.mockResolvedValue(ficha);

        await expect(service.ingresar('ana@test.com', 'clave123')).resolves.toBe(ficha);
        expect(signOutMock).not.toHaveBeenCalled();
      });
    });
  });

  describe('restauración de sesión (onAuthStateChanged)', () => {
    function callbackRegistrado() {
      return onAuthStateChangedMock.mock.calls[0][1] as (fbUser: unknown) => Promise<void>;
    }

    // Bug que este test evita reintroducir: `registrarSesionActual()` en el reload es
    // fire-and-forget (no bloquea la app mientras Firebase confirma), así que un rechazo
    // ahí solo se ve si su propio .catch() actúa — si esa rama se limitara a tragarse el
    // error (como al toque de un simple "no romper por esto sin conexión"), un dispositivo
    // que YA NO es uno de los 2 activos podría seguir usando la app para siempre con solo
    // mantener la pestaña abierta, esquivando el límite por completo.
    it('si este dispositivo ya no es uno de los 2 activos, cierra esta sesión restaurada y avisa', async () => {
      const ficha = fichaBase();
      obtenerMock.mockResolvedValue(ficha);
      const error = Object.assign(new Error('Ya tenés sesión iniciada en 2 dispositivos.'), {
        code: 'functions/resource-exhausted',
      });
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(error) as never);
      signOutMock.mockResolvedValue(undefined);
      const alertaError = vi.spyOn(TestBed.inject(AlertService), 'error');

      await callbackRegistrado()({ uid: 'socio-1' });
      await new Promise((r) => setTimeout(r, 0)); // deja correr el .catch() fire-and-forget

      expect(signOutMock).toHaveBeenCalled();
      expect(service.appUser()).toBeNull();
      expect(alertaError).toHaveBeenCalled();
    });

    it('un error que no sea el límite de dispositivos (ej. sin conexión al recargar) no cierra la sesión', async () => {
      const ficha = fichaBase();
      obtenerMock.mockResolvedValue(ficha);
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(new Error('offline')) as never);

      await callbackRegistrado()({ uid: 'socio-1' });
      await new Promise((r) => setTimeout(r, 0));

      expect(signOutMock).not.toHaveBeenCalled();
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

    it('libera el lugar de este dispositivo (cerrarSesionDispositivo) antes de cerrar sesión', async () => {
      signOutMock.mockResolvedValue(undefined);
      await service.salir();
      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'cerrarSesionDispositivo');
    });

    it('si falla liberar el dispositivo (sin conexión, etc.), el "Salir" igual se completa', async () => {
      httpsCallableMock.mockReturnValue(vi.fn().mockRejectedValue(new Error('offline')) as never);
      signOutMock.mockResolvedValue(undefined);

      await expect(service.salir()).resolves.toBeUndefined();
      expect(signOutMock).toHaveBeenCalled();
      expect(service.appUser()).toBeNull();
    });
  });
});
