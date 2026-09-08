import { Injectable, inject } from '@angular/core';
import { TIERS } from '../config/club-rules';
import { Coupon } from '../models/coupon.model';
import { Transaction } from '../models/transaction.model';
import { TierId } from '../models/user.model';
import { aFechaArgentina } from '../utils/fecha-argentina';
import { CouponService } from './coupon.service';
import { PointsService } from './points.service';
import { UserService } from './user.service';

export interface ClubMetrics {
  sociosTotales: number;
  sociosVerificados: number;
  sociosPorTier: Record<TierId, number>;
  altasUltimos30Dias: number;
  facturacionUltimos30Dias: number;
  comprasUltimos30Dias: number;
  ticketPromedio: number;
  puntosEnCirculacion: number;
  cuponesEmitidos: number;
  cuponesUsados: number;
  /** Facturación por mes, del más viejo al más nuevo. */
  facturacionMensual: { mes: string; total: number }[];
}

/**
 * Métricas del panel de administración.
 *
 * Los agregados se calculan en el cliente sobre los últimos movimientos. Alcanza para el
 * volumen de una tienda; si el histórico crece mucho, conviene mover esto a contadores
 * mantenidos por backend — sociosTotales/sociosPorTier/puntosEnCirculacion/cuponesEmitidos
 * siguen acotados por cantidad (`max`/`emitidosRecientes`, bien generosos para lo que el
 * club puede llegar a tener en un buen tiempo), así que quedaría como tarea pendiente para
 * cuando la base de socios o de cupones sea GRANDE de verdad. Los números que sí dependen
 * del volumen de actividad reciente (facturación/compras/ticket promedio de los últimos 30
 * días, y la serie de 6 meses) van acotados por FECHA en vez de por cantidad —
 * `movimientosDesde` — precisamente porque esos sí podían quedar mal con solo unas pocas
 * sucursales activas moviendo más de 1000 transacciones por mes.
 */
@Injectable({ providedIn: 'root' })
export class MetricsService {
  private readonly users = inject(UserService);
  private readonly points = inject(PointsService);
  private readonly coupons = inject(CouponService);

  async calcular(): Promise<ClubMetrics> {
    const hace30Dias = new Date();
    hace30Dias.setDate(hace30Dias.getDate() - 30);
    // 6 meses atrás, no 30 días: agruparPorMes (más abajo) necesita esa ventana entera para
    // el gráfico de facturación mensual.
    const hace6Meses = new Date();
    hace6Meses.setMonth(hace6Meses.getMonth() - 6);

    const [socios, movimientos, cupones] = await Promise.all([
      this.users.listar({ max: 5000 }),
      this.points.movimientosDesde(hace6Meses),
      this.coupons.emitidosRecientes(5000),
    ]);

    const compras = movimientos.filter((m) => m.tipo === 'compra');
    const comprasRecientes = compras.filter((m) => new Date(m.fecha) >= hace30Dias);
    const facturacion = comprasRecientes.reduce((total, m) => total + (m.monto ?? 0), 0);

    const sociosPorTier = Object.fromEntries(
      TIERS.map((t) => [t.id, socios.filter((s) => s.tier === t.id).length]),
    ) as Record<TierId, number>;

    return {
      sociosTotales: socios.length,
      sociosVerificados: socios.filter((s) => s.emailVerificado).length,
      sociosPorTier,
      altasUltimos30Dias: socios.filter((s) => new Date(s.creadoEn) >= hace30Dias).length,
      facturacionUltimos30Dias: facturacion,
      comprasUltimos30Dias: comprasRecientes.length,
      ticketPromedio: comprasRecientes.length ? Math.round(facturacion / comprasRecientes.length) : 0,
      puntosEnCirculacion: socios.reduce((total, s) => total + s.puntosDisponibles, 0),
      cuponesEmitidos: cupones.length,
      cuponesUsados: cupones.filter((c: Coupon) => c.estado === 'usado').length,
      facturacionMensual: this.agruparPorMes(compras),
    };
  }

  /** Últimos 6 meses de facturación, incluyendo los meses sin ventas. */
  private agruparPorMes(compras: Transaction[]): { mes: string; total: number }[] {
    const acumulado = new Map<string, number>();
    const hoy = aFechaArgentina(new Date());

    for (let i = 5; i >= 0; i--) {
      const fecha = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1));
      acumulado.set(this.claveMes(fecha), 0);
    }

    for (const compra of compras) {
      const clave = this.claveMes(aFechaArgentina(new Date(compra.fecha)));
      if (acumulado.has(clave)) {
        acumulado.set(clave, acumulado.get(clave)! + (compra.monto ?? 0));
      }
    }

    return [...acumulado].map(([mes, total]) => ({ mes, total }));
  }

  /** `fecha` ya viene corrida a hora Argentina (ver `aFechaArgentina`): se lee con los
   *  getters UTC a propósito, para no volver a aplicar el huso local del navegador encima. */
  private claveMes(fecha: Date): string {
    return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
  }
}
