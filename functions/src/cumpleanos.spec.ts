import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const enviarCorreoMock = vi.fn().mockResolvedValue(undefined);
vi.mock('./resend.js', () => ({
  RESEND_API_KEY: { name: 'RESEND_API_KEY' },
  enviarCorreo: enviarCorreoMock,
}));

const { esCumpleanosHoy, correrCumpleanos } = await import('./cumpleanos.js');

describe('esCumpleanosHoy', () => {
  it('true cuando el mes-día coincide', () => {
    expect(esCumpleanosHoy('1990-06-15', '06-15', 2026)).toBe(true);
  });

  it('false para cualquier otro día', () => {
    expect(esCumpleanosHoy('1990-06-15', '06-16', 2026)).toBe(false);
    expect(esCumpleanosHoy('1990-06-15', '07-15', 2026)).toBe(false);
  });

  it('false si no hay fecha de nacimiento cargada', () => {
    expect(esCumpleanosHoy(undefined, '06-15', 2026)).toBe(false);
  });

  // Bug real: sin este caso especial, alguien nacido el 29 de febrero solo "cumple años"
  // en el calendario los años bisiestos (1 de cada 4) — nunca recibía sus puntos ni su
  // cupón de regalo el resto de los años, porque esa fecha simplemente no existe.
  it('un nacido el 29 de febrero festeja el 28 en un año NO bisiesto', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2026)).toBe(true); // 2026 no es bisiesto
  });

  it('un nacido el 29 de febrero festeja el 29 en un año SÍ bisiesto (no el 28)', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-29', 2024)).toBe(true); // 2024 es bisiesto
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2024)).toBe(false);
  });

  it('no confunde a alguien que nació el 28 de febrero con alguien que nació el 29', () => {
    expect(esCumpleanosHoy('2000-02-28', '02-28', 2026)).toBe(true);
    expect(esCumpleanosHoy('2000-02-28', '02-29', 2024)).toBe(false);
  });

  it('el 28 de febrero en un año bisiesto no dispara el caso especial (ese año el 29 sí existe)', () => {
    expect(esCumpleanosHoy('2000-02-29', '02-28', 2024)).toBe(false);
  });
});

async function crearSocio(uid: string, datos: Partial<Record<string, unknown>> = {}) {
  await firestoreFalso.collection('users').doc(uid).set({
    uid,
    nombre: 'Test',
    apellido: 'Socia',
    email: `${uid}@test.com`,
    tier: 'cobre',
    puntosDisponibles: 0,
    puntosHistoricos: 0,
    puntosVigentes: 0,
    activo: true,
    ...datos,
  });
}

describe('correrCumpleanos', () => {
  // Mediodía en Argentina un 8 de septiembre — misma fecha de calendario en todos los
  // tests de este describe, para no depender de a qué hora corre la suite.
  const HOY = new Date('2026-09-08T15:00:00.000Z');

  it('acredita puntos, emite un cupón y manda el correo a quien cumple años hoy', async () => {
    await crearSocio('cumple-1', { fechaNacimiento: '1995-09-08' });

    const corrida = await correrCumpleanos(HOY);

    expect(corrida.socios).toContain('cumple-1');
    const ficha = await firestoreFalso.collection('users').doc('cumple-1').get();
    expect(ficha.data()?.['puntosDisponibles']).toBe(corrida.puntosPorSocio);
    expect(enviarCorreoMock).toHaveBeenCalledWith(expect.objectContaining({ to: 'cumple-1@test.com' }));

    const cupones = await firestoreFalso.collection('coupons').get();
    expect(cupones.docs.some((d) => d.data()?.['uid'] === 'cumple-1')).toBe(true);
  });

  it('no toca a un socio que no cumple años hoy', async () => {
    await crearSocio('no-cumple-1', { fechaNacimiento: '1995-01-01' });
    const corrida = await correrCumpleanos(HOY);
    expect(corrida.socios).not.toContain('no-cumple-1');
  });

  // Bug real de producción que este test evita reintroducir: una socia se registró el
  // mismo día de su cumpleaños, DESPUÉS de que la corrida de la mañana ya había pasado —
  // con la idempotencia vieja (un solo "ya se corrió hoy" para el día entero) esa persona
  // nunca recibía nada, ni con una segunda corrida el mismo día. Con la idempotencia por
  // socio, una segunda corrida el mismo día SÍ tiene que encontrarla y acreditarla, sin
  // volver a tocar a quien ya había cobrado en la primera.
  it('una segunda corrida el mismo día acredita a quien se registró después de la primera, sin duplicar al resto', async () => {
    await crearSocio('mañana-1', { fechaNacimiento: '1990-09-08' });

    const primera = await correrCumpleanos(HOY);
    expect(primera.socios).toContain('mañana-1');
    expect(primera.socios).not.toContain('tarde-1'); // todavía no existía

    // Se registra recién ahora, después de la corrida de la mañana.
    await crearSocio('tarde-1', { fechaNacimiento: '1990-09-08' });

    const segunda = await correrCumpleanos(HOY);

    // El resumen sigue incluyendo a mañana-1 (acumulado) Y ahora también a tarde-1.
    expect(segunda.socios).toContain('mañana-1');
    expect(segunda.socios).toContain('tarde-1');

    const fichaMañana = await firestoreFalso.collection('users').doc('mañana-1').get();
    expect(fichaMañana.data()?.['puntosDisponibles']).toBe(primera.puntosPorSocio); // no se le acreditó dos veces
    const fichaTarde = await firestoreFalso.collection('users').doc('tarde-1').get();
    expect(fichaTarde.data()?.['puntosDisponibles']).toBe(segunda.puntosPorSocio); // sí se le acreditó a esta
  });

  it('correr sobre el mismo socio dos veces en el mismo día no le acredita puntos dos veces', async () => {
    await crearSocio('doble-1', { fechaNacimiento: '1990-09-08' });

    const primera = await correrCumpleanos(HOY);
    await correrCumpleanos(HOY); // ej. el scheduler de la mañana Y el de la noche

    const ficha = await firestoreFalso.collection('users').doc('doble-1').get();
    expect(ficha.data()?.['puntosDisponibles']).toBe(primera.puntosPorSocio); // una sola vez, no el doble
  });
});
