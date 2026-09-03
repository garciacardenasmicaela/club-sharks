import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CATEGORIAS_COMERCIO, Comercio } from '../../../core/models/comercio.model';
import { AlertService } from '../../../core/services/alert.service';
import { ComercioService } from '../../../core/services/comercio.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';

/**
 * Alta, baja y edición de comercios afiliados (Módulo "Red de Comercios Afiliados").
 * Vista separada de Premios: son dos catálogos distintos (uno se canjea con puntos, este
 * es un descuento directo en el comercio aliado).
 */
@Component({
  selector: 'app-comercios-admin',
  imports: [ReactiveFormsModule],
  styleUrl: './comercios-admin.component.scss',
  template: `
    <section class="page">

      <h1>Comercios afiliados</h1>
      <p class="lead">Gestioná las altas, bajas y convenios con marcas aliadas.</p>

      @if (error()) {
        <p class="alert error">{{ error() }}</p>
      }

      <div class="grid columnas">
        <article class="card">
          <h2>{{ editandoId() ? 'Editar comercio' : 'Nuevo comercio' }}</h2>

          <form [formGroup]="form" (ngSubmit)="guardar()">
            <div class="field">
              <label for="nombre">Nombre</label>
              <input id="nombre" formControlName="nombre" placeholder="Gimnasio Sharks Fit" />
              @if (invalido('nombre')) {
                <span class="error">Ingresá el nombre del comercio.</span>
              }
            </div>

            <div class="field">
              <label for="categoria">Categoría</label>
              <select id="categoria" formControlName="categoria">
                @for (cat of categorias; track cat.id) {
                  <option [value]="cat.id">{{ cat.nombre }}</option>
                }
              </select>
            </div>

            <div class="field">
              <label for="descripcion">Descripción</label>
              <textarea id="descripcion" formControlName="descripcion"></textarea>
            </div>

            <div class="field">
              <label for="beneficio">Beneficio para socios</label>
              <input id="beneficio" formControlName="beneficio" placeholder="15% OFF, 2x1 los martes…" />
              @if (invalido('beneficio')) {
                <span class="error">Describí el beneficio que ofrece.</span>
              }
            </div>

            <div class="field">
              <label for="direccion">Dirección</label>
              <input id="direccion" formControlName="direccion" />
            </div>

            <div class="field">
              <label for="contacto">Contacto</label>
              <input id="contacto" formControlName="contacto" placeholder="Teléfono, Instagram…" />
            </div>

            <div class="field">
              <label for="orden">Orden</label>
              <input id="orden" type="number" formControlName="orden" min="0" />
            </div>

            <label class="check">
              <input type="checkbox" formControlName="activo" />
              Visible para los socios
            </label>

            <div class="row">
              <button class="btn" type="submit" [disabled]="form.invalid || guardando()">
                @if (guardando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ guardando() ? 'Guardando…' : editandoId() ? 'Guardar cambios' : 'Agregar comercio' }}
              </button>
              @if (editandoId()) {
                <button class="btn ghost" type="button" [disabled]="guardando()" (click)="cancelar()">Cancelar</button>
              }
            </div>
          </form>
        </article>

        <article class="card">
          <h2>Catálogo</h2>

          @if (cargando()) {
            <p class="empty"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
          } @else if (comercios().length === 0) {
            <p class="empty">Todavía no hay comercios cargados.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Comercio</th>
                    <th>Categoría</th>
                    <th>Beneficio</th>
                    <th>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (comercio of comercios(); track comercio.id) {
                    <tr>
                      <td>
                        <strong>{{ comercio.nombre }}</strong>
                        <br /><span class="muted detalle">{{ comercio.descripcion }}</span>
                      </td>
                      <td>{{ nombreCategoria(comercio.categoria) }}</td>
                      <td>{{ comercio.beneficio }}</td>
                      <td>
                        <span class="badge" [class.ok]="comercio.activo" [class.warn]="!comercio.activo">
                          {{ comercio.activo ? 'Activo' : 'Oculto' }}
                        </span>
                      </td>
                      <td class="acciones">
                        <button class="btn ghost sm" type="button" [disabled]="eliminandoId() === comercio.id" (click)="editar(comercio)">
                          Editar
                        </button>
                        <button class="btn danger sm" type="button" [disabled]="eliminandoId() === comercio.id" (click)="eliminar(comercio)">
                          @if (eliminandoId() === comercio.id) {
                            <span class="spinner" aria-hidden="true"></span>
                          }
                          Borrar
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </article>
      </div>

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Cargá acá los comercios aliados que ven los socios, agrupados por categoría.</li>
          <li>El "Beneficio para socios" es texto libre, por ejemplo "15% OFF" o "2x1 los martes".</li>
          <li>Desmarcá "Visible para los socios" para ocultarlo sin borrarlo.</li>
        </ul>
      </div>
    </section>
  `,
})
export class ComerciosAdminComponent {
  private readonly fb = inject(FormBuilder);
  private readonly comercioService = inject(ComercioService);
  private readonly alerts = inject(AlertService);
  readonly categorias = CATEGORIAS_COMERCIO;

  readonly comercios = signal<Comercio[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly eliminandoId = signal<string | null>(null);
  readonly error = signal('');
  readonly editandoId = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    categoria: ['gimnasio' as Comercio['categoria'], Validators.required],
    descripcion: [''],
    beneficio: ['', Validators.required],
    direccion: [''],
    contacto: [''],
    orden: [0, Validators.required],
    activo: [true],
  });

  constructor() {
    this.cargar();
  }

  invalido(campo: string): boolean {
    const control: AbstractControl | null = this.form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  nombreCategoria(id: Comercio['categoria']): string {
    return this.categorias.find((c) => c.id === id)?.nombre ?? id;
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.comercios.set(await this.comercioService.listar());
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  editar(comercio: Comercio): void {
    this.editandoId.set(comercio.id);
    this.form.setValue({
      nombre: comercio.nombre,
      categoria: comercio.categoria,
      descripcion: comercio.descripcion,
      beneficio: comercio.beneficio,
      direccion: comercio.direccion,
      contacto: comercio.contacto,
      orden: comercio.orden,
      activo: comercio.activo,
    });
  }

  cancelar(): void {
    this.editandoId.set(null);
    this.form.reset({
      categoria: 'gimnasio',
      orden: this.comercios().length,
      activo: true,
      descripcion: '',
      direccion: '',
      contacto: '',
    });
  }

  async guardar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;

    this.guardando.set(true);
    this.error.set('');

    try {
      const valores = this.form.getRawValue();
      const datos = { ...valores, orden: Number(valores.orden) };

      const id = this.editandoId();
      const nombre = datos.nombre;
      if (id) {
        await this.comercioService.actualizar(id, datos);
      } else {
        await this.comercioService.crear(datos);
      }

      this.cancelar();
      await this.cargar();
      this.alerts.ok(id ? `"${nombre}" fue actualizado.` : `"${nombre}" fue agregado.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(comercio: Comercio): Promise<void> {
    if (!confirm(`¿Borrar "${comercio.nombre}" del catálogo de comercios afiliados?`)) return;
    if (this.eliminandoId()) return;

    this.eliminandoId.set(comercio.id);
    this.error.set('');
    try {
      await this.comercioService.eliminar(comercio.id);
      await this.cargar();
      this.alerts.ok(`"${comercio.nombre}" fue borrado del catálogo.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el borrado.');
    } finally {
      this.eliminandoId.set(null);
    }
  }
}
