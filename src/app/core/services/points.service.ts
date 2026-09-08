import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  where,
} from '@angular/fire/firestore';
import {
  TIER_INICIAL,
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
   * Firestore no permite consultas dentro de una — por eso también se lee el tier actual
   * del socio antes de abrir la transacción, para saber si le toca ventana de 6 meses
   * (Cobre/Silver) o de 3 (Gold/Elite).
   *
   * El movimiento se escribe con `tx.set` DENTRO de la misma transacción (con un id
   * pregenerado por `doc()`, no `addDoc` después) — igual que `ajustarPuntos` del lado del
   * servidor (puntos.ts). Con `addDoc` afuera, un fallo justo entre las dos llamadas dejaba
   * los puntos acreditados sin su movimiento en el libro contable, y `sumarPuntosVigentes`
   * (que solo cuenta desde `transactions`) quedaba mal para siempre a partir de ahí.
   */
  async registrarCompra(uid: string, monto: number, operadorUid: string): Promise<ResultadoCompra> {
    if (!Number.isFinite(monto) || monto <= 0) {
      throw new Error('El monto de la compra debe ser mayor a cero.');
    }

    const puntos = puntosPorCompra(monto);
    const tierActual = await this.tierActual(uid);
    const vigentesPrevios = await this.sumarPuntosVigentes(uid, tierActual);
    const ahora = new Date().toISOString();
    const movimientoRef = doc(this.transaccionesCol());

    const movimiento: Omit<Transaction, 'id'> = {
      uid,
      tipo: 'compra',
      monto,
      puntos,
      descripcion: `Compra por $${monto.toLocaleString('es-AR')}`,
      operadorUid,
      fecha: ahora,
    };

    return runTransaction(this.firestore, async (tx) => {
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
      tx.set(movimientoRef, movimiento);

      return {
        puntosOtorgados: puntos,
        puntosDisponibles: socio.puntosDisponibles + puntos,
        tierAnterior: socio.tier,
        tierNuevo,
        subioDeNivel: tierNuevo !== socio.tier,
      } satisfies ResultadoCompra;
    });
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

    const tierActual = await this.tierActual(uid);
    const vigentesPrevios = await this.sumarPuntosVigentes(uid, tierActual);
    const movimientoRef = doc(this.transaccionesCol());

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

      tx.set(movimientoRef, {
        uid,
        tipo,
        monto: null,
        puntos,
        descripcion,
        operadorUid,
        fecha: new Date().toISOString(),
      } satisfies Omit<Transaction, 'id'>);
    });
  }

  /**
   * Recalcula la ventana de vigencia y reacomoda el nivel.
   *
   * Es lo que aplica la regla de permanencia (6 meses en Cobre/Silver, 3 en Gold/Elite):
   * si el socio no compró en ese lapso, los puntos viejos salen de la cuenta y baja de
   * categoría. El saldo canjeable (créditos) no se toca.
   */
  async recalcularVigencia(uid: string): Promise<TierId> {
    const tierActual = await this.tierActual(uid);
    const vigentes = await this.sumarPuntosVigentes(uid, tierActual);
    const tier = tierPorPuntos(vigentes);

    await runTransaction(this.firestore, async (tx) => {
      const userRef = doc(this.firestore, 'users', uid);
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('No se encontró la ficha del socio.');
      tx.update(userRef, { puntosVigentes: vigentes, tier });
    });

    return tier;
  }

  /** Tier actual del socio, para saber qué ventana de vigencia le corresponde. */
  private async tierActual(uid: string): Promise<TierId> {
    const snap = await getDoc(doc(this.firestore, 'users', uid));
    return snap.exists() ? (snap.data() as AppUser).tier : TIER_INICIAL;
  }

  /**
   * Puntos ganados dentro de la ventana de vigencia. Los canjes no la afectan.
   *
   * `tierActual` decide el largo de la ventana (ver inicioVentanaVigencia): pasalo siempre
   * que lo tengas a mano, así un socio Gold se mide con sus 3 meses y no con los 6 de
   * Cobre/Silver.
   */
  async sumarPuntosVigentes(uid: string, tierActual: TierId = TIER_INICIAL, desde: Date = new Date()): Promise<number> {
    const inicio = inicioVentanaVigencia(desde, tierActual).toISOString();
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

  /**
   * Todos los movimientos de todo el club desde una fecha, para Métricas.
   *
   * A propósito NO es "los últimos N movimientos" (`movimientosRecientes`, de arriba): un
   * `limit()` fijo sobre un `orderBy('fecha', 'desc')` corta por CANTIDAD de documentos, no
   * por tiempo — con las 3 sucursales moviendo más de `limit` compras dentro de la ventana
   * que se está mirando (ej. los últimos 30 días de Métricas), quedaba afuera una parte de
   * esos días y la facturación mostrada era menor a la real, en silencio, sin ningún error.
   * Acotando por `where('fecha', '>=', desde)` en cambio, siempre trae TODO lo que
   * corresponde al período sin importar el volumen. `limiteSeguridad` es solo un techo
   * defensivo (evitar traer un histórico entero de años si alguien pasara una fecha muy
   * vieja por error), no la forma real de acotar la consulta — 10.000 es además el máximo
   * real que Firestore acepta en un `limit()` (probado en vivo: pedir más tira
   * "Limit value in the structured query is over the maximum value of 10000").
   */
  async movimientosDesde(desde: Date, limiteSeguridad = 10_000): Promise<Transaction[]> {
    const snap = await getDocs(
      query(
        this.transaccionesCol(),
        where('fecha', '>=', desde.toISOString()),
        orderBy('fecha', 'desc'),
        limit(limiteSeguridad),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }));
  }
}
