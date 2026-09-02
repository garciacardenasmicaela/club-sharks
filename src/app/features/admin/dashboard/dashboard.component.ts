import { Component, computed, signal } from '@angular/core';
import { TIERS, siguienteTier } from '../../../core/config/club-rules';
import { AppUser, TierId } from '../../../core/models/user.model';
import { DashboardViewComponent } from '../../../shared/components/dashboard-view/dashboard-view.component';

/**
 * Vista previa del dashboard tal como lo ve un socio.
 *
 * Existe para que el dueño pueda revisar de inmediato el efecto de un cambio (el lema del
 * día, por ejemplo) sin tener que loguearse con una cuenta de socio real. Usa un socio de
 * ejemplo, no la cuenta del admin logueado.
 */
@Component({
  selector: 'app-dashboard-admin',
  imports: [DashboardViewComponent],
  styleUrl: './dashboard.component.scss',
  template: `
    <section class="page">

      <h1>Dashboard</h1>
      <p class="lead">
        Así ve un socio su panel. Cambiá el nivel para revisar cómo se ve en cada caso, por
        ejemplo después de cargar un lema nuevo en Comunicación.
      </p>

      <div class="selector-nivel">
        @for (tier of tiers; track tier.id) {
          <button
            class="btn sm"
            [class.ghost]="tierElegido() !== tier.id"
            type="button"
            (click)="tierElegido.set(tier.id)"
          >
            {{ tier.nombre }}
          </button>
        }
      </div>

      <div class="vista-previa">
        <app-dashboard-view [socio]="socioEjemplo()" [mostrarAcciones]="false" />
      </div>

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Así ve un socio su panel; el socio de ejemplo no es una cuenta real.</li>
          <li>Cambiá el nivel arriba para revisar cómo se ve cada caso, por ejemplo después de cargar un lema nuevo en Comunicación.</li>
        </ul>
      </div>
    </section>
  `,
})
export class DashboardAdminComponent {
  readonly tiers = TIERS;
  readonly tierElegido = signal<TierId>('silver');

  readonly socioEjemplo = computed<AppUser>(() => {
    const tier = this.tierElegido();
    const puntosVigentes = puntosEjemploPara(tier);
    return {
      uid: 'ejemplo',
      nombre: 'Socio',
      apellido: 'De Ejemplo',
      dni: '30123456',
      telefono: '3810000000',
      fechaNacimiento: '1995-05-05',
      email: 'socio.ejemplo@clubsharks.com.ar',
      role: 'socio',
      tier,
      puntosDisponibles: 4200,
      puntosVigentes,
      puntosHistoricos: puntosVigentes + 12_000,
      emailVerificado: true,
      ultimaCompra: new Date().toISOString(),
      creadoEn: '2025-03-10T00:00:00.000Z',
      altaEnCaja: false,
      activo: true,
    };
  });
}

/** Puntos vigentes representativos para el nivel, a mitad de camino hacia el siguiente. */
function puntosEjemploPara(id: TierId): number {
  const actual = TIERS.find((t) => t.id === id)!;
  const proximo = siguienteTier(id);
  return proximo
    ? Math.round((actual.puntosRequeridos + proximo.puntosRequeridos) / 2)
    : actual.puntosRequeridos + 20_000;
}
