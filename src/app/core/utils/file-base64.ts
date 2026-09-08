/**
 * Convierte un File a su contenido en base64, sin el prefijo "data:<tipo>;base64," que
 * agrega `readAsDataURL` — lo que necesitan las Cloud Functions "subirFoto" (ver
 * functions/src/fotos.ts), que reciben el archivo así en vez de subirlo directo a Storage
 * desde acá (ver el comentario largo en storage.rules sobre por qué).
 */
export function archivoABase64(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = lector.result as string;
      resolve(resultado.slice(resultado.indexOf(',') + 1));
    };
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(archivo);
  });
}
