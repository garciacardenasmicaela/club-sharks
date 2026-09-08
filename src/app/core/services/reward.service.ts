import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { PREMIOS_SUGERIDOS } from '../config/premios-sugeridos';
import { archivoABase64 } from '../utils/file-base64';
import { Reward } from '../models/reward.model';

/**
 * Catálogo de premios. Se administra desde el panel para que los costos en puntos se
 * ajusten sin tocar código.
 */
@Injectable({ providedIn: 'root' })
export class RewardService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);

  private col() {
    return collection(this.firestore, 'rewards');
  }

  /** Más baratos primero: el orden del catálogo lo da el costo, no un número a mano. */
  async listar(soloActivos = false): Promise<Reward[]> {
    const snap = await getDocs(query(this.col(), orderBy('costoPuntos', 'asc')));
    const premios = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reward, 'id'>) }));
    return soloActivos ? premios.filter((p) => p.activo && (p.stock === null || p.stock > 0)) : premios;
  }

  async obtener(id: string): Promise<Reward | null> {
    const snap = await getDoc(doc(this.firestore, 'rewards', id));
    return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Reward, 'id'>) } : null;
  }

  async crear(premio: Omit<Reward, 'id'>): Promise<string> {
    const ref = await addDoc(this.col(), premio);
    return ref.id;
  }

  async actualizar(id: string, patch: Partial<Omit<Reward, 'id'>>): Promise<void> {
    await updateDoc(doc(this.firestore, 'rewards', id), patch);
  }

  async eliminar(id: string): Promise<void> {
    await deleteDoc(doc(this.firestore, 'rewards', id));
    // Best-effort: si el premio nunca tuvo foto, la función igual no rompe nada — lo que sí
    // importaría es dejar el archivo huérfano en Storage.
    try {
      const fn = httpsCallable<{ coleccion: 'premios'; id: string }, { ok: true }>(this.functions, 'borrarFoto');
      await fn({ coleccion: 'premios', id });
    } catch {
      // El premio ya se borró; no hay nada más que hacer si la limpieza de la foto falla.
    }
  }

  /**
   * Sube (o reemplaza) la foto del premio y guarda su URL en el documento. Corre en una
   * Cloud Function, no directo a Storage desde acá — ver el comentario largo en
   * storage.rules sobre por qué.
   */
  async subirFoto(id: string, archivo: File): Promise<string> {
    const contenidoBase64 = await archivoABase64(archivo);
    const fn = httpsCallable<
      { coleccion: 'premios'; id: string; contenidoBase64: string; contentType: string },
      { fotoUrl: string }
    >(this.functions, 'subirFoto');
    const { data } = await fn({ coleccion: 'premios', id, contenidoBase64, contentType: archivo.type });
    return data.fotoUrl;
  }

  /** Borra la foto del premio (si tenía) y limpia el campo en el documento. */
  async borrarFoto(id: string): Promise<void> {
    const fn = httpsCallable<{ coleccion: 'premios'; id: string }, { ok: true }>(this.functions, 'borrarFoto');
    await fn({ coleccion: 'premios', id });
  }

  /**
   * Carga el catálogo de arranque. No hace nada si ya hay premios, para que tocar el
   * botón dos veces no duplique todo.
   */
  async sembrarSugeridos(): Promise<number> {
    if ((await this.listar()).length > 0) return 0;
    for (const premio of PREMIOS_SUGERIDOS) {
      await this.crear(premio);
    }
    return PREMIOS_SUGERIDOS.length;
  }
}
