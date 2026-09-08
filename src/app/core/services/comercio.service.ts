import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { archivoABase64 } from '../utils/file-base64';
import { Comercio } from '../models/comercio.model';

/** Comercios afiliados al club: gimnasios, nutrición, preparadores físicos, gastronomía. */
@Injectable({ providedIn: 'root' })
export class ComercioService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);

  private col() {
    return collection(this.firestore, 'comercios');
  }

  /** Orden alfabético: no hay un número a mano que mantener. */
  async listar(soloActivos = false): Promise<Comercio[]> {
    const snap = await getDocs(query(this.col(), orderBy('nombre', 'asc')));
    const comercios = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comercio, 'id'>) }));
    return soloActivos ? comercios.filter((c) => c.activo) : comercios;
  }

  async crear(comercio: Omit<Comercio, 'id'>): Promise<string> {
    const ref = await addDoc(this.col(), comercio);
    return ref.id;
  }

  async actualizar(id: string, patch: Partial<Omit<Comercio, 'id'>>): Promise<void> {
    await updateDoc(doc(this.firestore, 'comercios', id), patch);
  }

  async eliminar(id: string): Promise<void> {
    await deleteDoc(doc(this.firestore, 'comercios', id));
    // Best-effort: si el comercio nunca tuvo foto, la función igual no rompe nada — lo que
    // sí importaría es dejar el archivo huérfano en Storage.
    try {
      const fn = httpsCallable<{ coleccion: 'comercios'; id: string }, { ok: true }>(this.functions, 'borrarFoto');
      await fn({ coleccion: 'comercios', id });
    } catch {
      // El comercio ya se borró; no hay nada más que hacer si la limpieza de la foto falla.
    }
  }

  /**
   * Sube (o reemplaza) la foto del comercio y guarda su URL en el documento. Corre en una
   * Cloud Function, no directo a Storage desde acá — ver el comentario largo en
   * storage.rules sobre por qué.
   */
  async subirFoto(id: string, archivo: File): Promise<string> {
    const contenidoBase64 = await archivoABase64(archivo);
    const fn = httpsCallable<
      { coleccion: 'comercios'; id: string; contenidoBase64: string; contentType: string },
      { fotoUrl: string }
    >(this.functions, 'subirFoto');
    const { data } = await fn({ coleccion: 'comercios', id, contenidoBase64, contentType: archivo.type });
    return data.fotoUrl;
  }

  /** Borra la foto del comercio (si tenía) y limpia el campo en el documento. */
  async borrarFoto(id: string): Promise<void> {
    const fn = httpsCallable<{ coleccion: 'comercios'; id: string }, { ok: true }>(this.functions, 'borrarFoto');
    await fn({ coleccion: 'comercios', id });
  }
}
