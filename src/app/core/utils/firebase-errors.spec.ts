import { mensajeDeError } from './firebase-errors';

describe('mensajeDeError', () => {
  it('traduce códigos conocidos de Firebase', () => {
    expect(mensajeDeError({ code: 'auth/email-already-in-use' })).toBe(
      'Ese correo ya tiene una cuenta en el club.',
    );
    expect(mensajeDeError({ code: 'auth/wrong-password' })).toBe('La contraseña no es correcta.');
  });

  // Bug real que este test evita reintroducir: sin este código mapeado, cambiar el correo
  // en Mi perfil con una sesión no reciente mostraba el texto crudo de Firebase en inglés
  // ("This operation is sensitive and requires recent authentication...") sin ninguna pista
  // de qué hacer al respecto.
  it('traduce auth/requires-recent-login (cambiar de correo con sesión vieja)', () => {
    expect(mensajeDeError({ code: 'auth/requires-recent-login' })).toBe(
      'Por seguridad, cerrá sesión y volvé a entrar antes de cambiar tu correo.',
    );
  });

  // A pedido: un socio que un admin desactivó no tiene que poder iniciar sesión —
  // Firebase Auth rechaza el intento con este código (ver alternarActivoSocio, del lado
  // del servidor), y acá se traduce al cartel que tiene que ver.
  it('traduce auth/user-disabled (socio desactivado)', () => {
    expect(mensajeDeError({ code: 'auth/user-disabled' })).toBe(
      'Tu cuenta está temporalmente desactivada. Por favor, comunicate con Club Sharks o con soporte. Muchas gracias.',
    );
  });

  it('usa el mensaje del error de las Cloud Functions (HttpsError) cuando el código no está mapeado', () => {
    // Los errores reales del SDK de Functions son instancias de Error con .code y .message.
    const error = Object.assign(new Error('Código incorrecto.'), {
      code: 'functions/invalid-argument',
    });
    expect(mensajeDeError(error)).toBe('Código incorrecto.');
  });

  it('cae al mensaje del Error si no tiene code', () => {
    expect(mensajeDeError(new Error('algo específico falló'))).toBe('algo específico falló');
  });

  it('da un mensaje genérico si no reconoce nada', () => {
    expect(mensajeDeError('cualquier cosa')).toBe('Ocurrió un error inesperado. Probá de nuevo.');
    expect(mensajeDeError(null)).toBe('Ocurrió un error inesperado. Probá de nuevo.');
  });
});
