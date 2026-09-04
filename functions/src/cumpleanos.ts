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
 * Es idempotente por fecha (guarda `birthdayRuns/{fecha}`) — la usan tanto el scheduler
 * diario como el botón manual del panel de Comunicación, así ninguno de los dos regala
 * puntos ni cupones dos veces, y el botón manual queda con el mismo efecto que la corrida
 * automática (antes solo acreditaba puntos, sin cupón ni correo).
 *
 * La reserva de `birthdayRuns/{fecha}` se hace con `ref.create()` ANTES de acreditar nada,
 * no con un `get()` al principio y un `set()` al final: entre esas dos puntas pasa todo el
 * trabajo real (un `await` por socio), así que si el scheduler y el botón manual —o dos
 * clicks del botón— entraban casi al mismo tiempo, los dos podían pasar el chequeo del
 * `get()` antes de que cualquiera hubiera llegado a escribir el `set()`, y cada cumpleañero
 * terminaba acreditado el doble. `create()` falla si el documento ya existe, así que solo
 * uno de los dos gana la carrera (mismo patrón que ya usa `emitirCuponCumpleanos` acá abajo
 * para los códigos de cupón).
 */
async function correrCumpleanos(ahora: Date): Promise<BirthdayRun> {
  const clave = claveFecha(ahora);
  const ref = db.collection('birthdayRuns').doc(clave);

  const settingsSnap = await db.collection('settings').doc('general').get();
  const puntosPorSocio = settingsSnap.exists
    ? settingsSnap.data()!['puntosCumpleanos']
    : SETTINGS_POR_DEFECTO.puntosCumpleanos;

  const cumpleaneros = await cumpleanosDe(ahora);

  const corridaReservada: BirthdayRun = {
    fecha: clave,
    socios: cumpleaneros.map((s) => s.uid),
    puntosPorSocio,
    ejecutadaEn: new Date().toISOString(),
  };

  try {
    await ref.create(corridaReservada);
  } catch {
    logger.info(`correrCumpleanos: ${clave} ya se había corrido.`);
    const yaCorrida = await ref.get();
    return yaCorrida.data() as BirthdayRun;
  }

  for (const socio of cumpleaneros) {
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
  }

  logger.info(`correrCumpleanos: ${cumpleaneros.length} socios acreditados para ${clave}.`);
  return corridaReservada;
}

/**
 * Corrida diaria automática.
 *
 * `timeoutSeconds`/`memory` explícitos (el default de una función programada es 60s): por
 * cada cumpleañero del día hace un ajuste de puntos, emite un cupón y manda un correo —
 * con el club chico entra de sobra en el default, pero si crece la base de socios (más
 * gente cumpliendo años el mismo día) 60s se queda corto y la corrida se corta a mitad de
 * camino, dejando a algunos sin sus puntos/cupón/correo hasta que alguien lo note. Mismo
 * criterio que ya usa `cerrarAnio` en historial.ts.
 */
export const cumpleanosDiario = onSchedule(
  {
    schedule: '0 9 * * *',
    timeZone: 'America/Argentina/Buenos_Aires',
    secrets: [RESEND_API_KEY],
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async () => {
    await correrCumpleanos(new Date());
  },
);

/**
 * Disparo manual desde el panel de Comunicación, para forzar la corrida de hoy. Comparte
 * toda la lógica (y el chequeo de idempotencia, y el mismo motivo para el timeout más
 * largo) con `cumpleanosDiario`.
 */
export const correrCumpleanosManual = onCall(
  { secrets: [RESEND_API_KEY], memory: '512MiB', timeoutSeconds: 300 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
    if (!(await esAdmin(uid))) {
      throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
    }

    return correrCumpleanos(new Date());
  },
);
