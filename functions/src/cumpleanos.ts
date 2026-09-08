import { logger } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db } from './admin.js';
import { generarCodigoCupon } from './codigos.js';
import { DESCUENTO_CUMPLEANOS, DIAS_VIGENCIA_CUPON_CUMPLEANOS } from './config.js';
import { aFechaArgentina, finDeDiaArgentina } from './fecha-argentina.js';
import { ajustarPuntos } from './puntos.js';
import { enviarCorreo, RESEND_API_KEY } from './resend.js';
import { AppUser, BirthdayRun, Coupon, SETTINGS_POR_DEFECTO } from './types.js';

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

const INTENTOS_CODIGO = 5;

/**
 * "Qué día es" en Argentina, no en el huso en el que corre Cloud Functions (UTC) — sin
 * aFechaArgentina, un click en el botón manual entre las 21:00 y las 23:59 hora Argentina
 * ya cae del otro lado de la medianoche en UTC, y tanto la clave de birthdayRuns como el
 * filtro de cumpleañeros del día terminan usando la fecha de mañana.
 */
function claveFecha(fecha: Date): string {
  const enArgentina = aFechaArgentina(fecha);
  return `${enArgentina.getUTCFullYear()}-${String(enArgentina.getUTCMonth() + 1).padStart(2, '0')}-${String(enArgentina.getUTCDate()).padStart(2, '0')}`;
}

function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}

function esBisiesto(anio: number): boolean {
  return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

/**
 * Si hoy (mesDia, "MM-DD") es el cumpleaños de alguien nacido en fechaNacimiento
 * ("AAAA-MM-DD"). Un nacido el 29 de febrero festeja el 28 en los años que no son
 * bisiestos — sin este caso especial, esas personas no tienen NUNCA un "29 de febrero" en
 * 3 años de cada 4 y jamás les toca la corrida de cumpleaños.
 */
export function esCumpleanosHoy(fechaNacimiento: string | undefined, mesDia: string, anioActual: number): boolean {
  const nacimiento = fechaNacimiento?.slice(5);
  if (nacimiento === mesDia) return true;
  return nacimiento === '02-29' && mesDia === '02-28' && !esBisiesto(anioActual);
}

async function cumpleanosDe(fecha: Date): Promise<AppUser[]> {
  const enArgentina = aFechaArgentina(fecha);
  const anioActual = enArgentina.getUTCFullYear();
  const mesDia = `${String(enArgentina.getUTCMonth() + 1).padStart(2, '0')}-${String(enArgentina.getUTCDate()).padStart(2, '0')}`;
  const snap = await db.collection('users').where('activo', '==', true).get();
  return snap.docs
    .map((d) => d.data() as AppUser)
    .filter((s) => esCumpleanosHoy(s.fechaNacimiento, mesDia, anioActual));
}

/** Emite el cupón de 20% de cumpleaños, vigente ese día y dos más. */
async function emitirCuponCumpleanos(socio: AppUser, ahora: Date): Promise<Coupon> {
  const vencimiento = finDeDiaArgentina(ahora, DIAS_VIGENCIA_CUPON_CUMPLEANOS);

  for (let intento = 0; intento < INTENTOS_CODIGO; intento++) {
    const codigo = generarCodigoCupon();
    const ref = db.collection('coupons').doc(codigo);

    const cupon: Coupon = {
      codigo,
      uid: socio.uid,
      socioNombre: nombreCompleto(socio),
      tipo: 'cumpleanos',
      rewardId: null,
      rewardNombre: null,
      costoPuntos: null,
      descuentoPorcentaje: DESCUENTO_CUMPLEANOS,
      estado: 'disponible',
      creadoEn: ahora.toISOString(),
      vencimiento: vencimiento.toISOString(),
      usadoEn: null,
      usadoPorUid: null,
    };

    try {
      await ref.create(cupon);
      return cupon;
    } catch {
      continue; // el código ya existía, se reintenta con uno nuevo
    }
  }

  throw new Error('No se pudo generar un código único para el cupón de cumpleaños.');
}

function plantillaCumpleanos(nombre: string, cupon: Coupon, puntos: number): string {
  const vence = new Date(cupon.vencimiento).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
  });
  return `
    <div style="font-family: system-ui, sans-serif; max-width: 420px; margin: 0 auto;">
      <h1 style="font-size: 20px;">¡Feliz cumpleaños, ${nombre}! 🦈🎉</h1>
      <p>Te regalamos <strong>${puntos.toLocaleString('es-AR')} puntos</strong> y un cupón exclusivo:</p>
      <p style="font-size: 28px; font-weight: bold; text-align: center; margin: 16px 0;">
        ${cupon.descuentoPorcentaje}% OFF
      </p>
      <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px; text-align: center;">${cupon.codigo}</p>
      <p>Vale para tu próxima compra, válido hasta el ${vence}. Mostralo en caja.</p>
    </div>
  `;
}

/**
 * Corrida de cumpleaños para una fecha dada: acredita los puntos de regalo y emite un
 * cupón de 20% de descuento (válido ese día y dos más) a quienes cumplen ese día.
 *
 * Bug real de producción que este diseño corrige: antes la idempotencia era POR FECHA
 * entera (`birthdayRuns/{fecha}` reservado con `ref.create()` antes de acreditar a
 * nadie) — una vez que la corrida de la mañana corría y no encontraba a nadie, ese día
 * quedaba cerrado para siempre. Un socio que se registra el mismo día de su cumpleaños,
 * DESPUÉS de esa corrida, nunca recibía nada — ni la corrida automática de mañana (ya es
 * otro día) ni "forzar la corrida" desde el panel (la reserva del día ya existía, así que
 * ni siquiera volvía a mirar la lista de cumpleañeros).
 *
 * Ahora la reserva es POR SOCIO Y FECHA (`birthdayCredits/{fecha}_{uid}`, con el mismo
 * patrón de `ref.create()` — falla si ya existe, así que dos corridas que se pisen en el
 * tiempo nunca acreditan dos veces a la misma persona), no por el día entero. Eso permite
 * que la corrida se dispare más de una vez por día (ver `cumpleanosDiario`/
 * `cumpleanosDiarioTarde` más abajo) sin ningún riesgo de doble acreditación: cada
 * corrida simplemente vuelve a mirar quién cumple años hoy y salta a quien ya haya sido
 * acreditado en una corrida anterior del mismo día.
 */
export async function correrCumpleanos(ahora: Date): Promise<BirthdayRun> {
  const clave = claveFecha(ahora);

  const settingsSnap = await db.collection('settings').doc('general').get();
  const puntosPorSocio = settingsSnap.exists
    ? settingsSnap.data()!['puntosCumpleanos']
    : SETTINGS_POR_DEFECTO.puntosCumpleanos;

  const cumpleaneros = await cumpleanosDe(ahora);
  const acreditadosAhora: string[] = [];

  for (const socio of cumpleaneros) {
    const creditoRef = db.collection('birthdayCredits').doc(`${clave}_${socio.uid}`);
    try {
      await creditoRef.create({ fecha: clave, uid: socio.uid, acreditadoEn: new Date().toISOString() });
    } catch {
      continue; // ya se le había acreditado hoy, en esta corrida o en una anterior
    }

    await ajustarPuntos(
      socio.uid,
      puntosPorSocio,
      '¡Feliz cumpleaños! Puntos de regalo del Club Sharks',
      null,
      'cumpleanos',
    );

    const cupon = await emitirCuponCumpleanos(socio, ahora);

    try {
      await enviarCorreo({
        to: socio.email,
        subject: '¡Feliz cumpleaños! Tenés 20% OFF — Club Sharks',
        html: plantillaCumpleanos(socio.nombre, cupon, puntosPorSocio),
      });
    } catch (error) {
      logger.error(`correrCumpleanos: no se pudo mandar el correo a ${socio.uid}`, error);
    }

    acreditadosAhora.push(socio.uid);
  }

  // `birthdayRuns/{fecha}` queda como un resumen informativo (para mirar en la consola qué
  // pasó un día puntual), acumulando entre corridas del mismo día — ya NO es lo que decide
  // si se acredita o no (eso lo hace `birthdayCredits` de acá arriba). Transacción para que
  // dos corridas que terminen casi al mismo tiempo no se pisen la lista una a la otra.
  const corrida = await db.runTransaction(async (tx) => {
    const ref = db.collection('birthdayRuns').doc(clave);
    const actual = await tx.get(ref);
    const previos = actual.exists ? (actual.data() as BirthdayRun).socios : [];
    const socios = [...new Set([...previos, ...acreditadosAhora])];
    const nueva: BirthdayRun = { fecha: clave, socios, puntosPorSocio, ejecutadaEn: new Date().toISOString() };
    tx.set(ref, nueva);
    return nueva;
  });

  logger.info(`correrCumpleanos: ${acreditadosAhora.length} socios acreditados en esta corrida (${clave}).`);
  return corrida;
}

// Función en vez de una constante `as const`: un objeto compartido con `as const` congela
// `secrets` como tupla de solo lectura, un tipo que `onSchedule`/`onCall` no aceptan (piden
// un array mutable) — cada llamado arma su propio objeto nuevo, evitando el choque de tipos
// sin perder el punto de tener esto escrito una sola vez.
function opcionesCumpleanos() {
  return { secrets: [RESEND_API_KEY], memory: '512MiB' as const, timeoutSeconds: 300 };
}

/**
 * Corridas diarias automáticas — dos por día, no una sola: la de la mañana cubre a
 * prácticamente todo el mundo, y la de la noche agarra a quien se haya registrado ese
 * mismo día DESPUÉS de la corrida de la mañana, justo el día de su cumpleaños (ver el
 * comentario de `correrCumpleanos`, más arriba, sobre por qué antes esos casos se
 * perdían para siempre). Ambas comparten toda la lógica, incluida la idempotencia por
 * socio: no hay ningún riesgo de que la de la noche vuelva a acreditar a quien ya cobró
 * a la mañana.
 *
 * `timeoutSeconds`/`memory` explícitos (el default de una función programada es 60s): por
 * cada cumpleañero del día hace un ajuste de puntos, emite un cupón y manda un correo —
 * con el club chico entra de sobra en el default, pero si crece la base de socios (más
 * gente cumpliendo años el mismo día) 60s se queda corto y la corrida se corta a mitad de
 * camino, dejando a algunos sin sus puntos/cupón/correo hasta la corrida siguiente. Mismo
 * criterio que ya usa `cerrarAnio` en historial.ts.
 */
export const cumpleanosDiario = onSchedule(
  { schedule: '0 9 * * *', timeZone: 'America/Argentina/Buenos_Aires', ...opcionesCumpleanos() },
  async () => {
    await correrCumpleanos(new Date());
  },
);

export const cumpleanosDiarioTarde = onSchedule(
  { schedule: '0 21 * * *', timeZone: 'America/Argentina/Buenos_Aires', ...opcionesCumpleanos() },
  async () => {
    await correrCumpleanos(new Date());
  },
);

/**
 * Sigue existiendo como válvula de emergencia invocable a mano (ej. desde un script, si
 * hiciera falta reprocesar el día por algo puntual) — sin botón en el panel de
 * Comunicación, que ahora solo deja ajustar los puntos. Ya no hace falta un botón manual
 * para "adelantar" la corrida: con la idempotencia por socio, correrla de más no tiene
 * ningún riesgo, así que forzarla a mano ya no cumple ninguna función que las dos corridas
 * automáticas del día no cubran solas.
 */
export const correrCumpleanosManual = onCall(opcionesCumpleanos(), async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(uid))) {
    throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
  }

  return correrCumpleanos(new Date());
});
