import type { AuthService } from '../services/auth.service';
import { esperarSesion } from './esperar-sesion';

/** Doble mínimo de AuthService: esperarSesion solo mira `cargando()`. */
function authFalso(cargando: boolean): AuthService {
  return { cargando: () => cargando } as unknown as AuthService;
}

describe('esperarSesion', () => {
  it('resuelve enseguida si Firebase ya terminó de resolver la sesión', async () => {
    await expect(esperarSesion(authFalso(false))).resolves.toBeUndefined();
  });

  it('espera a que "cargando" pase a false antes de resolver', async () => {
    vi.useFakeTimers();
    let cargando = true;
    const auth = { cargando: () => cargando } as unknown as AuthService;

    let resuelto = false;
    esperarSesion(auth).then(() => {
      resuelto = true;
    });

    // Todavía cargando: el polling (cada 30ms) no debería resolver la promesa.
    await vi.advanceTimersByTimeAsync(90);
    expect(resuelto).toBe(false);

    // Firebase termina de resolver la sesión — el próximo tick del polling lo detecta.
    cargando = false;
    await vi.advanceTimersByTimeAsync(30);
    expect(resuelto).toBe(true);

    vi.useRealTimers();
  });
});
