import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  where,
} from '@angular/fire/firestore';
import {
  inicioVentanaVigencia,
  puntosPorCompra,
  tierPorPuntos,
} from '../config/club-rules';
import { Transaction, TransactionType } from '../models/transaction.model';
import { AppUser, TierId } from '../models/user.model';

export interface ResultadoCompra {
  puntosOtorgados: number;
  puntosDisponibles: number;
  tierAnterior: TierId;
  tierNuevo: TierId;
  subioDeNivel: boolean;
}

@Injectable({ providedIn: 'root' })
export class PointsService {
  private readonly firestore = inject(Firestore);

  private transaccionesCol() {
    return collection(this.firestore, 'transactions');
  }

  /**
   * Registra una compra de caja: acredita los puntos, deja el movimiento y reevalúa el
   * nivel.
   *
   * La suma de la ventana de vigencia se calcula antes de abrir la transacción porque
   * Firestore no permite consultas dentro de una.
   */
  async registrarCompra(uid: string, monto: number, operadorUid: string): Promise<ResultadoCompra> {
    if (!Number.isFinite(monto) || monto <= 0) {
      throw new Error('El monto de la compra debe ser mayor a cero.');
    }

    const puntos = puntosPorCompra(monto);
    const vigentesPrevios = await this.sumarPuntosVigentes(uid);
    const ahora = new Date().toISOString();

    const movimiento: Omit<Transaction, 'id'> = {
      uid,
      tipo: 'compra',
      monto,
      puntos,
      descripcion: `Compra por $${monto.toLocaleString('es-AR')}`,
      operadorUid,
      fecha: ahora,
    };

    const resultado = await runTransaction(this.firestore, async (tx) => {
      const userRef = doc(this.firestore, 'users', uid);
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('No se encontró la ficha del socio.');

      const socio = snap.data() as AppUser;
      const vigentes = vigentesPrevios + puntos;
      const tierNuevo = tierPorPuntos(vigentes);

      tx.update(userRef, {
        puntosDisponibles: socio.puntosDisponibles + puntos,
        puntosHistoricos: socio.puntosHistoricos + puntos,
        puntosVigentes: vigentes,
        tier: tierNuevo,
        ultimaCompra: ahora,
      });

      return {
        puntosOtorgados: puntos,
        puntosDisponibles: socio.puntosDisponibles + puntos,
        tierAnterior: socio.tier,
        tierNuevo,
        subioDeNivel: tierNuevo !== socio.tier,
      } satisfies ResultadoCompra;
    });

    await addDoc(this.transaccionesCol(), movimiento);
    return resultado;
  }

  /** Ajuste manual de puntos desde el panel, positivo o negativo. */
  async ajustar(
    uid: string,
    puntos: number,
    descripcion: string,
    operadorUid: string,
    tipo: TransactionType = 'ajuste',
  ): Promise<void> {
    if (!Number.isInteger(puntos) || puntos === 0) {
      throw new Error('El ajuste debe ser un número entero distinto de cero.');
    }

    const vigentesPrevios = await this.sumarPuntosVigentes(uid);

    await runTransaction(this.firestore, async (tx) => {
      const userRef = doc(this.firestore, 'users', uid);
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('No se encontró la ficha del socio.');

      const socio = snap.data() as AppUser;
      const disponibles = socio.puntosDisponibles + puntos;
      if (disponibles < 0) throw new Error('El socio no tiene puntos suficientes para ese ajuste.');

      // Un ajuste negativo corrige un error de carga, así que también sale de la ventana.
      const vigentes = Math.max(0, vigentesPrevios + puntos);

      tx.update(userRef, {
        puntosDisponibles: disponibles,
        puntosHistoricos: Math.max(0, socio.puntosHistoricos + Math.max(0, puntos)),
        puntosVigentes: vigentes,
        tier: tierPorPuntos(vigentes),
      });
    });

    await addDoc(this.transaccionesCol(), {
      uid,
      tipo,
      monto: null,
      puntos,
      descripcion,
      operadorUid,
      fecha: new Date().toISOString(),
    } satisfies Omit<Transaction, 'id'>);
  }

  /**
   * Recalcula la ventana de vigencia y reacomoda el nivel.
   *
   * Es lo que aplica la regla de los 6 meses: si el socio no compró en ese lapso, los
   * puntos viejos salen de la cuenta y baja de categoría. El saldo canjeable no se toca.
   */
  async recalcularVigencia(uid: string): Promise<TierId> {
    const vigentes = await this.sumarPuntosVigentes(uid);
    const tier = tierPorPuntos(vigentes);

    await runTransaction(this.firestore, async (tx) => {
      const userRef = doc(this.firestore, 'users', uid);
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('No se encontró la ficha del socio.');
      tx.update(userRef, { puntosVigentes: vigentes, tier });
    });

    return tier;
  }

  /** Puntos ganados dentro de la ventana de vigencia. Los canjes no la afectan. */
  async sumarPuntosVigentes(uid: string, desde: Date = new Date()): Promise<number> {
    const inicio = inicioVentanaVigencia(desde).toISOString();
    const snap = await getDocs(
      query(this.transaccionesCol(), where('uid', '==', uid), where('fecha', '>=', inicio)),
    );
    return snap.docs
      .map((d) => d.data() as Transaction)
      .filter((t) => t.puntos > 0)
      .reduce((total, t) => total + t.puntos, 0);
  }

  async historial(uid: string, max = 50): Promise<Transaction[]> {
    const snap = await getDocs(
      query(
        this.transaccionesCol(),
        where('uid', '==', uid),
        orderBy('fecha', 'desc'),
        limit(max),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }));
  }

  /** Últimos movimientos de todo el club, para el panel de administración. */
  async movimientosRecientes(max = 30): Promise<Transaction[]> {
    const snap = await getDocs(
      query(this.transaccionesCol(), orderBy('fecha', 'desc'), limit(max)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }));
  }
}
