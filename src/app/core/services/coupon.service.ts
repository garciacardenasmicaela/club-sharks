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
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Coupon } from '../models/coupon.model';
import { Reward } from '../models/reward.model';
import { AppUser } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class CouponService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);

  private col() {
    return collection(this.firestore, 'coupons');
  }

  /**
   * Canjea un premio. La transacción (descontar puntos, bajar stock, emitir el cupón)
   * corre en la Cloud Function `canjearPremio`, que relee el costo y el saldo del lado
   * del servidor en vez de confiar en lo que mande el navegador.
   */
  async canjear(_socio: AppUser, premio: Reward): Promise<Coupon> {
    const canjearPremio = httpsCallable<{ rewardId: string }, Coupon>(this.functions, 'canjearPremio');
    const resultado = await canjearPremio({ rewardId: premio.id });
    return resultado.data;
  }

  async buscarPorCodigo(codigo: string): Promise<Coupon | null> {
    const snap = await getDoc(doc(this.firestore, 'coupons', this.normalizar(codigo)));
    return snap.exists() ? (snap.data() as Coupon) : null;
  }

  /**
   * Quema el cupón en caja. La transacción es lo que evita que el mismo código se use
   * dos veces si se ingresa en dos terminales a la vez.
   */
  async quemar(codigo: string, operadorUid: string): Promise<Coupon> {
    const id = this.normalizar(codigo);

    return runTransaction(this.firestore, async (tx) => {
      const ref = doc(this.firestore, 'coupons', id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('El código no existe.');

      const cupon = snap.data() as Coupon;
      if (cupon.estado === 'usado') throw new Error('Ese cupón ya fue utilizado.');
      if (cupon.estado === 'vencido' || new Date(cupon.vencimiento) < new Date()) {
        tx.update(ref, { estado: 'vencido' });
        throw new Error('Ese cupón está vencido.');
      }

      const usadoEn = new Date().toISOString();
      tx.update(ref, { estado: 'usado', usadoEn, usadoPorUid: operadorUid });
      return { ...cupon, estado: 'usado' as const, usadoEn, usadoPorUid: operadorUid };
    });
  }

  async misCupones(uid: string): Promise<Coupon[]> {
    const snap = await getDocs(
      query(this.col(), where('uid', '==', uid), orderBy('creadoEn', 'desc'), limit(100)),
    );
    // El vencimiento se marca al usarlo; acá se refleja en pantalla sin escribir.
    const ahora = new Date();
    return snap.docs
      .map((d) => d.data() as Coupon)
      .map((c) =>
        c.estado === 'disponible' && new Date(c.vencimiento) < ahora
          ? { ...c, estado: 'vencido' as const }
          : c,
      );
  }

  async emitidosRecientes(max = 50): Promise<Coupon[]> {
    const snap = await getDocs(query(this.col(), orderBy('creadoEn', 'desc'), limit(max)));
    return snap.docs.map((d) => d.data() as Coupon);
  }

  /**
   * Saca cualquier "SHARK" o "SHARK-" que ya traiga el código y vuelve a poner el prefijo
   * bien puesto. No alcanza con un simple startsWith('SHARK-'): un cupón dictado en caja
   * sin el guión (ej. "SHARK89X2", tipeado tal cual se escucha) quedaba con el prefijo
   * duplicado ("SHARK-SHARK89X2") y la búsqueda fallaba con "El código no existe".
   */
  private normalizar(codigo: string): string {
    const limpio = codigo.trim().toUpperCase().replace(/^SHARK[-\s]*/, '');
    return `SHARK-${limpio}`;
  }
}
