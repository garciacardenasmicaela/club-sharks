const CLAVE = 'sharks_device_id';

/**
 * Id estable por navegador, para el límite de 2 sesiones simultáneas (`registrarSesion`).
 *
 * Vive en `localStorage`, no en la cuenta ni en la sesión de Firebase Auth: sobrevive a un
 * cerrar/abrir sesión en el mismo navegador (sigue contando como "el mismo dispositivo"),
 * pero es distinto en cada navegador o perfil — así "dispositivo" es, en la práctica, "este
 * navegador en esta máquina", no "esta persona".
 */
export function obtenerDeviceId(): string {
  if (typeof localStorage === 'undefined') return crypto.randomUUID(); // SSR: no persiste, no importa acá.

  let id = localStorage.getItem(CLAVE);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(CLAVE, id);
  }
  return id;
}
