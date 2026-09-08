/** Códigos de Firebase Auth traducidos a algo que el socio pueda entender. */
const MENSAJES: Record<string, string> = {
  'auth/email-already-in-use': 'Ese correo ya tiene una cuenta en el club.',
  'auth/invalid-email': 'El correo no tiene un formato válido.',
  'auth/weak-password': 'La contraseña es demasiado débil. Usá al menos 6 caracteres.',
  'auth/password-does-not-meet-requirements':
    'La contraseña tiene que tener al menos 6 caracteres, con 1 mayúscula y 1 número.',
  'auth/user-not-found': 'No encontramos una cuenta con ese correo.',
  'auth/wrong-password': 'La contraseña no es correcta.',
  'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
  'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
  'auth/network-request-failed': 'No pudimos conectarnos. Revisá tu conexión.',
  'auth/user-disabled':
    'Tu cuenta está temporalmente desactivada. Por favor, comunicate con Club Sharks o con soporte. Muchas gracias.',
  // Cambiar el correo (verifyBeforeUpdateEmail, en Mi perfil) es una operación "sensible":
  // Firebase la rechaza si el inicio de sesión no fue reciente. Sin este mensaje, se veía
  // el texto crudo de Firebase, en inglés, sin ninguna pista de qué hacer al respecto.
  'auth/requires-recent-login': 'Por seguridad, cerrá sesión y volvé a entrar antes de cambiar tu correo.',
  'permission-denied': 'No tenés permisos para hacer esta operación.',
  unavailable: 'No pudimos conectarnos con el servidor. Probá de nuevo.',
};

export function mensajeDeError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const codigo = String((error as { code: unknown }).code);
    if (MENSAJES[codigo]) return MENSAJES[codigo];
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Ocurrió un error inesperado. Probá de nuevo.';
}
