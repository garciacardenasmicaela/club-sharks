import { onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';

interface ChequeoData {
  dni?: string;
  email?: string;
}

/**
 * Chequeo de disponibilidad para el formulario de registro (DNI y correo), sin sesión.
 *
 * Existe porque `dniIndex` requiere estar logueado para leerse (nadie de afuera puede
 * listar DNIs) y porque Firebase Auth tiene protección contra enumeración de usuarios
 * activada por default en proyectos nuevos: `fetchSignInMethodsForEmail` siempre devuelve
 * vacío, así que no sirve para avisarle al socio antes de que intente registrarse. Acá se
 * chequea contra la propia colección `users` en vez de contra Auth.
 *
 * Devuelve solo booleanos, nunca datos del socio dueño del DNI o el correo.
 */
export const chequearDisponibilidad = onCall<ChequeoData>(async (request) => {
  const dni = request.data?.dni?.trim();
  const email = request.data?.email?.trim().toLowerCase();

  const resultado: { dniDisponible?: boolean; emailDisponible?: boolean } = {};

  if (dni) {
    const snap = await db.collection('dniIndex').doc(dni).get();
    resultado.dniDisponible = !snap.exists;
  }

  if (email) {
    const snap = await db.collection('users').where('email', '==', email).limit(1).get();
    resultado.emailDisponible = snap.empty;
  }

  return resultado;
});
