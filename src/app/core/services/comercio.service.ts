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
import { Comercio } from '../models/comercio.model';

/** Comercios afiliados al club: gimnasios, nutrición, preparadores físicos, gastronomía. */
@Injectable({ providedIn: 'root' })
export class ComercioService {
  private readonly firestore = inject(Firestore);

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
  }
}
