import { Component, computed, inject, signal } from '@angular/core';
import { CATEGORIAS_COMERCIO, Comercio } from '../../../core/models/comercio.model';
import { ComercioService } from '../../../core/services/comercio.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

@Component({
  selector: 'app-comercios',
  imports: [SubNavComponent],
  styleUrl: './comercios.component.scss',
  template: `
    <section class="page">
      <app-sub-nav [links]="links" />

      <h1>Comercios afiliados</h1>
      <p class="lead">Beneficios exclusivos para socios en negocios aliados al club.</p>

      @if (error()) {
        <p class="alert error">{{ error() }}</p>
      }

      @if (cargando()) {
        <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando comercios…</p>
      } @else if (comercios().length === 0) {
        <p class="empty">Todavía no hay comercios afiliados cargados.</p>
      } @else {
        <div class="grid cols">
          @for (comercio of comercios(); track comercio.id) {
            <article class="card comercio">
              <span class="badge">{{ nombreCategoria(comercio) }}</span>
              <h2>{{ comercio.nombre }}</h2>
              <p class="muted descripcion">{{ comercio.descripcion }}</p>
              <p class="beneficio">{{ comercio.beneficio }}</p>
              @if (comercio.direccion) {
                <p class="muted dato">📍 {{ comercio.direccion }}</p>
              }
              @if (comercio.contacto) {
                <p class="muted dato">{{ comercio.contacto }}</p>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
})
export class ComerciosComponent {
  private readonly comercioService = inject(ComercioService);

  readonly links = SOCIO_LINKS;
  readonly comercios = signal<Comercio[]>([]);
  readonly cargando = signal(true);
  readonly error = signal('');

  private readonly categorias = computed(
    () => new Map(CATEGORIAS_COMERCIO.map((c) => [c.id, c.nombre])),
  );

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
