import { db } from './admin.js';
import { inicioVentanaVigencia, tierPorPuntos } from './config.js';
import { AppUser, Transaction, TransactionType } from './types.js';

/** Puntos ganados dentro de la ventana de vigencia. Los canjes no la afectan. */
export async function sumarPuntosVigentes(uid: string, desde: Date = new Date()): Promise<number> {
  const inicio = inicioVentanaVigencia(desde).toISOString();
  const snap = await db
    .collection('transactions')
    .where('uid', '==', uid)
    .where('fecha', '>=', inicio)
    .get();

  return snap.docs
    .map((d) => d.data() as Transaction)
    .filter((t) => t.puntos > 0)
    .reduce((total, t) => total + t.puntos, 0);
}

/**
 * Ajuste de puntos del lado del servidor, equivalente a points.service.ts `ajustar`.
 * Lo usan las corridas automáticas (cumpleaños) que no pasan por el navegador.
 */
export async function ajustarPuntos(
  uid: string,
  puntos: number,
  descripcion: string,
  operadorUid: string | null,
  tipo: TransactionType = 'ajuste',
): Promise<void> {
  const vigentesPrevios = await sumarPuntosVigentes(uid);

  await db.runTransaction(async (tx) => {
    const userRef = db.collection('users').doc(uid);
    const snap = await tx.get(userRef);
    if (!snap.exists) throw new Error('No se encontró la ficha del socio.');

    const socio = snap.data() as AppUser;
    const disponibles = socio.puntosDisponibles + puntos;
    if (disponibles < 0) throw new Error('El socio no tiene puntos suficientes para ese ajuste.');

    const vigentes = Math.max(0, vigentesPrevios + puntos);

    tx.update(userRef, {
      puntosDisponibles: disponibles,
      puntosHistoricos: Math.max(0, socio.puntosHistoricos + Math.max(0, puntos)),
      puntosVigentes: vigentes,
      tier: tierPorPuntos(vigentes),
    });

    const transaccion: Omit<Transaction, 'id'> = {
      uid,
      tipo,
      monto: null,
      puntos,
      descripcion,
      operadorUid,
      fecha: new Date().toISOString(),
    };
    tx.create(db.collection('transactions').doc(), transaccion);
  });
}
