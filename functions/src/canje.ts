import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './admin.js';
import { generarCodigoCupon } from './codigos.js';
import { DIAS_VIGENCIA_CUPON } from './config.js';
import { AppUser, Coupon, Reward, Transaction } from './types.js';

const INTENTOS_CODIGO = 5;

function nombreCompleto(user: Pick<AppUser, 'nombre' | 'apellido'>): string {
  return `${user.nombre} ${user.apellido}`.trim();
}

/**
 * Canjea un premio del lado del servidor: descuenta los puntos, baja el stock y emite
 * el cupón en una transacción de Firestore.
 *
 * Reemplaza la lógica que antes vivía en el navegador (coupon.service.ts). El cliente
 * solo manda el uid del premio; el costo y el saldo se releen acá, nunca se confía en lo
 * que mande el llamador.
 */
export const canjearPremio = onCall<{ rewardId: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión para canjear.');

  const rewardId = request.data?.rewardId;
  if (!rewardId || typeof rewardId !== 'string') {
    throw new HttpsError('invalid-argument', 'Falta el premio a canjear.');
  }

  for (let intento = 0; intento < INTENTOS_CODIGO; intento++) {
    const codigo = generarCodigoCupon();
    const ahora = new Date();
    const vencimiento = new Date(ahora);
    vencimiento.setDate(vencimiento.getDate() + DIAS_VIGENCIA_CUPON);

    try {
      const cupon = await db.runTransaction(async (tx) => {
        const cuponRef = db.collection('coupons').doc(codigo);
        const userRef = db.collection('users').doc(uid);
        const premioRef = db.collection('rewards').doc(rewardId);

        const [cuponSnap, userSnap, premioSnap] = await Promise.all([
          tx.get(cuponRef),
          tx.get(userRef),
          tx.get(premioRef),
        ]);

        if (cuponSnap.exists) throw new CodigoRepetidoError();
        if (!userSnap.exists) throw new HttpsError('not-found', 'No se encontró la ficha del socio.');
        if (!premioSnap.exists) throw new HttpsError('not-found', 'El premio ya no está disponible.');

        const socio = userSnap.data() as AppUser;
        const premio = premioSnap.data() as Omit<Reward, 'id'>;

        // Bug real: esto solo se chequeaba en el cliente (deshabilitar el botón de canje si
        // `!auth.estaVerificado()`), nunca acá. Como esta función corre con el SDK de admin
        // —pasa por arriba de firestore.rules— cualquier cuenta logueada pero sin verificar
        // el correo podía llamarla directo (consola del navegador, curl con su propio ID
        // token) y canjear premios igual, sin haber confirmado nunca ser dueña de esa
        // cuenta.
        if (!socio.emailVerificado) {
          throw new HttpsError('failed-precondition', 'Verificá tu cuenta para poder canjear premios.');
        }
        if (!premio.activo) throw new HttpsError('failed-precondition', 'El premio ya no está disponible.');
        if (premio.stock !== null && premio.stock <= 0) {
          throw new HttpsError('failed-precondition', 'El premio está sin stock.');
        }
        if (socio.puntosDisponibles < premio.costoPuntos) {
          throw new HttpsError('failed-precondition', 'No tenés puntos suficientes para este canje.');
        }

        const nuevoCupon: Coupon = {
          codigo,
          uid,
          socioNombre: nombreCompleto(socio),
          tipo: 'premio',
          rewardId,
          rewardNombre: premio.nombre,
          costoPuntos: premio.costoPuntos,
          descuentoPorcentaje: null,
          estado: 'disponible',
          creadoEn: ahora.toISOString(),
          vencimiento: vencimiento.toISOString(),
          usadoEn: null,
          usadoPorUid: null,
        };

        tx.set(cuponRef, nuevoCupon);
        tx.update(userRef, { puntosDisponibles: socio.puntosDisponibles - premio.costoPuntos });
        if (premio.stock !== null) {
          tx.update(premioRef, { stock: premio.stock - 1 });
        }

        const transaccion: Omit<Transaction, 'id'> = {
          uid,
          tipo: 'canje',
          monto: null,
          puntos: -premio.costoPuntos,
          descripcion: `Canje: ${premio.nombre} (${codigo})`,
          operadorUid: null,
          fecha: nuevoCupon.creadoEn,
        };
        tx.create(db.collection('transactions').doc(), transaccion);

        return nuevoCupon;
      });

      return cupon;
    } catch (error) {
      if (error instanceof CodigoRepetidoError) continue;
      if (error instanceof HttpsError) throw error;
      throw new HttpsError('internal', 'No se pudo completar el canje.');
    }
  }

  throw new HttpsError('aborted', 'No se pudo generar un código único. Probá de nuevo.');
});

class CodigoRepetidoError extends Error {}
