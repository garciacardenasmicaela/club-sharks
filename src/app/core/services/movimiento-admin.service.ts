import { Injectable, inject } from '@angular/core';
import { Firestore, collection, getDocs, limit, orderBy, query, where } from '@angular/fire/firestore';
import { MovimientoAdmin } from '../models/movimiento-admin.model';

/**
 * Historial de auditoría de admins (sección Admin, visible solo para el admin de admins).
 * Los agregados (por admin, por mes) se calculan en el cliente sobre estos movimientos —
 * mismo criterio que MetricsService: el volumen de un club como este no justifica todavía
 * mantener contadores aparte por backend.
 */
@Injectable({ providedIn: 'root' })
export class MovimientoAdminService {
  private readonly firestore = inject(Firestore);

  private col() {
    return collection(this.firestore, 'historialAdmin');
  }

  /** Todo lo registrado desde una fecha, del más nuevo al más viejo. */
  async listarDesde(desde: Date, limiteSeguridad = 10_000): Promise<MovimientoAdmin[]> {
    const snap = await getDocs(
      query(
        this.col(),
        where('fecha', '>=', desde.toISOString()),
        orderBy('fecha', 'desc'),
        limit(limiteSeguridad),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MovimientoAdmin, 'id'>) }));
  }
}
