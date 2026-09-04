import { db } from './admin.js';
import { TIER_INICIAL, TierId, inicioVentanaVigencia, tierPorPuntos } from './config.js';
import { AppUser, Transaction, TransactionType } from './types.js';

/**
 * Puntos ganados dentro de la ventana de vigencia. Los canjes no la afectan.
 *
 * `tierActual` decide el largo de la ventana (6 meses en Cobre/Silver, 3 en Gold/Elite):
 * pasalo siempre que lo tengas a mano.
 *
 * `tx` es opcional: pasalo cuando este cálculo forma parte de una transacción más grande
 * (ver `ajustarPuntos`) para que la lectura quede atada a esa misma transacción — sin
 * esto, un ajuste concurrente sobre el mismo socio entre esta consulta y el commit de la
 * transacción podía dejar `puntosVigentes` calculado sobre datos ya viejos.
 */
export async function sumarPuntosVigentes(
  uid: string,
  tierActual: TierId = TIER_INICIAL,
  desde: Date = new Date(),
  tx?: FirebaseFirestore.Transaction,
): Promise<number> {
  const inicio = inicioVentanaVigencia(desde, tierActual).toISOString();
  const query = db.collection('transactions').where('uid', '==', uid).where('fecha', '>=', inicio);
  const snap = tx ? await tx.get(query) : await query.get();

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
  await db.runTransaction(async (tx) => {
    const userRef = db.collection('users').doc(uid);
    const snap = await tx.get(userRef);
    if (!snap.exists) throw new Error('No se encontró la ficha del socio.');

    const socio = snap.data() as AppUser;
    const disponibles = socio.puntosDisponibles + puntos;
    if (disponibles < 0) throw new Error('El socio no tiene puntos suficientes para ese ajuste.');

    // Atado a esta misma transacción (ver el comentario de sumarPuntosVigentes): si la
    // transacción se reintenta por una escritura concurrente, esta lectura se repite junto
    // con el resto en vez de quedarse con un valor leído de antes.
    const vigentesPrevios = await sumarPuntosVigentes(uid, socio.tier, new Date(), tx);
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
