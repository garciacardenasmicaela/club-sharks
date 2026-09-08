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
import { Storage, deleteObject, getDownloadURL, ref, uploadBytes } from '@angular/fire/storage';
import { Comercio } from '../models/comercio.model';

/** Comercios afiliados al club: gimnasios, nutrición, preparadores físicos, gastronomía. */
@Injectable({ providedIn: 'root' })
export class ComercioService {
  private readonly firestore = inject(Firestore);
  private readonly storage = inject(Storage);

  private col() {
    return collection(this.firestore, 'comercios');
  }

  /** Un solo archivo por comercio: subir uno nuevo pisa el anterior en el mismo path. */
  private fotoRef(id: string) {
    return ref(this.storage, `comercios/${id}`);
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
    // Best-effort: si el comercio nunca tuvo foto, esto tira storage/object-not-found y no
    // importa — lo que sí importaría es dejar el archivo huérfano en Storage.
    try {
      await deleteObject(this.fotoRef(id));
    } catch {
      // El comercio ya se borró; no hay nada más que hacer si la limpieza de la foto falla.
    }
  }

  /** Sube (o reemplaza) la foto del comercio y guarda su URL en el documento. */
  async subirFoto(id: string, archivo: File): Promise<string> {
    const fotoRef = this.fotoRef(id);
    await uploadBytes(fotoRef, archivo, { contentType: archivo.type });
    const fotoUrl = await getDownloadURL(fotoRef);
    await this.actualizar(id, { fotoUrl });
    return fotoUrl;
  }

  /** Borra la foto del comercio (si tenía) y limpia el campo en el documento. */
  async borrarFoto(id: string): Promise<void> {
    try {
      await deleteObject(this.fotoRef(id));
    } catch (error) {
      if ((error as { code?: string }).code !== 'storage/object-not-found') throw error;
    }
    await this.actualizar(id, { fotoUrl: null });
  }
}
