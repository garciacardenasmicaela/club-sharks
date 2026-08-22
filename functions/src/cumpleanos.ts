import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { db } from './admin.js';
import { generarCodigoCupon } from './codigos.js';
import { DESCUENTO_CUMPLEANOS, DIAS_VIGENCIA_CUPON_CUMPLEANOS } from './config.js';
import { ajustarPuntos } from './puntos.js';
import { enviarCorreo, RESEND_API_KEY } from './resend.js';
import { AppUser, BirthdayRun, Coupon, SETTINGS_POR_DEFECTO } from './types.js';

const INTENTOS_CODIGO = 5;

function claveFecha(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}

async function cumpleanosDe(fecha: Date): Promise<AppUser[]> {
  const mesDia = `${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  const snap = await db.collection('users').where('activo', '==', true).get();
  return snap.docs
    .map((d) => d.data() as AppUser)
    .filter((s) => s.fechaNacimiento?.slice(5) === mesDia);
}

/** Emite el cupón de 20% de cumpleaños, vigente ese día y dos más. */
async function emitirCuponCumpleanos(socio: AppUser, ahora: Date): Promise<Coupon> {
  const vencimiento = new Date(ahora);
  vencimiento.setDate(vencimiento.getDate() + DIAS_VIGENCIA_CUPON_CUMPLEANOS);
  vencimiento.setHours(23, 59, 59, 999);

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
 * Corrida diaria de cumpleaños: acredita los puntos de regalo y emite un cupón de 20% de
 * descuento (válido ese día y dos más) a quienes cumplen hoy.
 *
 * Reemplaza el disparo manual desde el panel de Comunicación. Es idempotente por fecha
 * (guarda `birthdayRuns/{fecha}`), así un reintento del scheduler no regala puntos ni
 * cupones dos veces.
 */
export const cumpleanosDiario = onSchedule(
  { schedule: '0 9 * * *', timeZone: 'America/Argentina/Buenos_Aires', secrets: [RESEND_API_KEY] },
  async () => {
    const ahora = new Date();
    const clave = claveFecha(ahora);
    const ref = db.collection('birthdayRuns').doc(clave);

    if ((await ref.get()).exists) {
      logger.info(`cumpleanosDiario: ${clave} ya se había corrido.`);
      return;
    }

    const settingsSnap = await db.collection('settings').doc('general').get();
    const puntosPorSocio = settingsSnap.exists
      ? settingsSnap.data()!['puntosCumpleanos']
      : SETTINGS_POR_DEFECTO.puntosCumpleanos;

    const cumpleaneros = await cumpleanosDe(ahora);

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
        logger.error(`cumpleanosDiario: no se pudo mandar el correo a ${socio.uid}`, error);
      }
    }

    const corrida: BirthdayRun = {
      fecha: clave,
      socios: cumpleaneros.map((s) => s.uid),
      puntosPorSocio,
      ejecutadaEn: new Date().toISOString(),
    };
    await ref.set(corrida);

    logger.info(`cumpleanosDiario: ${cumpleaneros.length} socios acreditados para ${clave}.`);
  },
);
