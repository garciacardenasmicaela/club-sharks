import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, storage } from './admin.js';
import { AppUser } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/** Tope del archivo ya decodificado, no del payload en base64 (que pesa ~33% más). */
const MAX_BYTES_FOTO = 5 * 1024 * 1024;

type Coleccion = 'premios' | 'comercios';
const COLECCION_FIRESTORE: Record<Coleccion, string> = { premios: 'rewards', comercios: 'comercios' };

function coleccionValida(valor: unknown): valor is Coleccion {
  return valor === 'premios' || valor === 'comercios';
}

async function validarLlamado(uid: string | undefined, coleccion: unknown, id: unknown): Promise<void> {
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(uid))) {
    throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
  }
  if (!coleccionValida(coleccion)) throw new HttpsError('invalid-argument', 'Colección inválida.');
  if (!id || typeof id !== 'string') throw new HttpsError('invalid-argument', 'Falta el id.');
}

/**
 * Sube (o reemplaza) la foto de un premio o comercio. Corre del lado del servidor, no
 * directo desde el cliente a Storage.
 *
 * Motivo: las Storage Rules de este proyecto no pueden chequear "es admin" leyendo
 * Firestore desde ahí (`firestore.get()` cross-service) — el bucket de Storage quedó en
 * la región "us-east1" (la que asignó la consola al activarlo) y Firestore está en la
 * multi-región "nam5"; esa combinación no soporta el chequeo cruzado y la subida fallaba
 * siempre con "storage/unauthorized", aunque el que llamaba sí fuera admin. Bug real
 * encontrado probando esto en vivo — la región del bucket no se puede cambiar después de
 * creado, así que en vez de pelear con esa limitación el archivo se sube acá, con el Admin
 * SDK (que no pasa por Storage Rules en absoluto). El cliente manda el archivo en base64
 * dentro del payload de la función.
 */
export const subirFoto = onCall<{
  coleccion: Coleccion;
  id: string;
  contenidoBase64: string;
  contentType: string;
}>(async (request) => {
  const { coleccion, id, contenidoBase64, contentType } = request.data ?? {};
  await validarLlamado(request.auth?.uid, coleccion, id);

  if (!contentType || typeof contentType !== 'string' || !contentType.startsWith('image/')) {
    throw new HttpsError('invalid-argument', 'El archivo tiene que ser una imagen.');
  }
  if (!contenidoBase64 || typeof contenidoBase64 !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta el contenido del archivo.');
  }

  const buffer = Buffer.from(contenidoBase64, 'base64');
  if (buffer.length === 0) throw new HttpsError('invalid-argument', 'El archivo llegó vacío.');
  if (buffer.length > MAX_BYTES_FOTO) {
    throw new HttpsError('invalid-argument', 'La imagen no puede pesar más de 5MB.');
  }

  const bucket = storage.bucket();
  const path = `${coleccion}/${id}`;
  await bucket.file(path).save(buffer, { metadata: { contentType } });

  // URL pública estable: no hace falta un token de descarga porque storage.rules ya
  // permite "allow read: if true" para estas dos carpetas — un GET a este endpoint sin
  // ninguna credencial ya pasa esa regla (es una condición fija, no cruza a Firestore).
  const fotoUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media`;

  await db.collection(COLECCION_FIRESTORE[coleccion]).doc(id).update({ fotoUrl });
  return { fotoUrl };
});

/** Borra la foto de un premio o comercio (si tenía) y limpia el campo en el documento. */
export const borrarFoto = onCall<{ coleccion: Coleccion; id: string }>(async (request) => {
  const { coleccion, id } = request.data ?? {};
  await validarLlamado(request.auth?.uid, coleccion, id);

  try {
    await storage.bucket().file(`${coleccion}/${id}`).delete();
  } catch (error) {
    // Si nunca tuvo foto, el archivo no existe — no es un error real acá.
    if ((error as { code?: number }).code !== 404) throw error;
  }

  await db.collection(COLECCION_FIRESTORE[coleccion]).doc(id).update({ fotoUrl: null });
  return { ok: true as const };
});
