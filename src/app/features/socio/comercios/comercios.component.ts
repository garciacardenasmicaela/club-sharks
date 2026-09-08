import { Component, computed, inject, signal } from '@angular/core';
import { CATEGORIAS_COMERCIO, CategoriaComercio, Comercio } from '../../../core/models/comercio.model';
import { ComercioService } from '../../../core/services/comercio.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

@Component({
  selector: 'app-comercios',
  imports: [IconComponent, InlineAlertComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Beneficios cerca tuyo</span>
        <h1>Comercios afiliados</h1>
        <p>Presentá tu carnet en estos comercios aliados para acceder al descuento o beneficio que ofrece cada uno.</p>
      </div>
      <a class="secondary-action" href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer">
        Ir a la tienda <app-icon [node]="icons.arrowUpRight" [size]="16" />
      </a>
    </div>

    @if (error()) {
      <app-inline-alert>{{ error() }}</app-inline-alert>
    }

    @if (cargando()) {
      <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando comercios…</p>
    } @else if (comercios().length === 0) {
      <div class="empty-state commerce-empty">
        <span class="empty-icon"><app-icon [node]="icons.store" [size]="27" /></span>
        <span class="empty-kicker">Directorio pendiente</span>
        <h2>Los comercios aliados van a aparecer acá.</h2>
        <p>
          Todavía no hay comercios afiliados cargados. Cuando el catálogo esté disponible vas
          a ver categoría, dirección y beneficio para tu nivel.
        </p>
      </div>
    } @else {
      <div class="filter-row" role="group" aria-label="Categorías de comercios">
        <button class="filter-chip" type="button" [class.is-active]="categoriaElegida() === null" (click)="categoriaElegida.set(null)">
          Todos
        </button>
        @for (cat of categoriasConComercios(); track cat.id) {
          <button class="filter-chip" type="button" [class.is-active]="categoriaElegida() === cat.id" (click)="categoriaElegida.set(cat.id)">
            {{ cat.nombre }}
          </button>
        }
      </div>

      <div class="reward-grid">
        @for (comercio of filtrados(); track comercio.id) {
          <article class="reward-card surface-card">
            <div>
              <span class="period-chip">{{ nombreCategoria(comercio) }}</span>
              <h2>{{ comercio.nombre }}</h2>
              @if (comercio.fotoUrl) {
                <img class="reward-photo" [src]="comercio.fotoUrl" [alt]="comercio.nombre" />
              }
              <p>{{ comercio.descripcion }}</p>
              <p class="reward-beneficio">{{ comercio.beneficio }}</p>
            </div>
            <div class="reward-meta">
              @if (comercio.direccion) {
                <span><app-icon [node]="icons.store" [size]="14" /> {{ comercio.direccion }}</span>
              }
              @if (comercio.contacto) {
                <span>{{ comercio.contacto }}</span>
              }
            </div>
          </article>
        }
      </div>
    }
  `,
})
export class ComerciosComponent {
  private readonly comercioService = inject(ComercioService);
  protected readonly icons = icons;

  readonly comercios = signal<Comercio[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly categoriaElegida = signal<CategoriaComercio | null>(null);

  private readonly categorias = computed(() => new Map(CATEGORIAS_COMERCIO.map((c) => [c.id, c.nombre])));

  /** Solo las categorías que de verdad tienen comercios cargados, para no mostrar filtros vacíos. */
  readonly categoriasConComercios = computed(() => {
    const presentes = new Set(this.comercios().map((c) => c.categoria));
    return CATEGORIAS_COMERCIO.filter((c) => presentes.has(c.id));
  });

  readonly filtrados = computed(() => {
    const cat = this.categoriaElegida();
    return cat ? this.comercios().filter((c) => c.categoria === cat) : this.comercios();
  });

  constructor() {
    this.cargar();
  }

  nombreCategoria(comercio: Comercio): string {
    return this.categorias().get(comercio.categoria) ?? comercio.categoria;
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.comercios.set(await this.comercioService.listar(true));
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }
}
