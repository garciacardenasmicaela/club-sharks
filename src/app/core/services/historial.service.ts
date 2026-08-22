import { Injectable, inject } from '@angular/core';
import { Firestore, collection, doc, getDoc, getDocs, orderBy, query } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { HistorialAnual } from '../models/historial.model';

/** Cierres anuales, para el panel de Historial. Solo lectura del lado del cliente. */
@Injectable({ providedIn: 'root' })
export class HistorialService {
  private readonly firestore = inject(Firestore);
  private readonly functions = inject(Functions);

  /** Años archivados, del más nuevo al más viejo. */
  async listarAnios(): Promise<HistorialAnual[]> {
    const snap = await getDocs(
      query(collection(this.firestore, 'historialAnual'), orderBy('anio', 'desc')),
    );
    return snap.docs.map((d) => d.data() as HistorialAnual);
  }

  async obtenerAnio(anio: number): Promise<HistorialAnual | null> {
    const snap = await getDoc(doc(this.firestore, 'historialAnual', String(anio)));
    return snap.exists() ? (snap.data() as HistorialAnual) : null;
  }

  /** Carga un 2025 de muestra, para ver la pantalla con datos mientras no hay un año real cerrado. */
  async sembrarEjemplo(): Promise<HistorialAnual> {
    const fn = httpsCallable<Record<string, never>, HistorialAnual>(
      this.functions,
      'sembrarHistorialEjemplo',
    );
    const resultado = await fn({});
    return resultado.data;
  }

  async recalcular(anio: number): Promise<HistorialAnual> {
    const fn = httpsCallable<{ anio: number }, HistorialAnual>(this.functions, 'recalcularHistorial');
    const resultado = await fn({ anio });
    return resultado.data;
  }
}
