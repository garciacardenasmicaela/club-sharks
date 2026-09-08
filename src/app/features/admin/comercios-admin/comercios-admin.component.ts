import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CATEGORIAS_COMERCIO, Comercio } from '../../../core/models/comercio.model';
import { AlertService } from '../../../core/services/alert.service';
import { ComercioService } from '../../../core/services/comercio.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

/** Mismo tope que valida la Cloud Function "subirFoto" (functions/src/fotos.ts). */
const MAX_BYTES_FOTO = 5 * 1024 * 1024;

/**
 * Alta, baja y edición de comercios afiliados (Módulo "Red de Comercios Afiliados").
 * Vista separada de Premios: son dos catálogos distintos (uno se canjea con puntos, este
 * es un descuento directo en el comercio aliado).
 */
@Component({
  selector: 'app-comercios-admin',
  imports: [ReactiveFormsModule, InlineAlertComponent, IconComponent],
  styleUrl: './comercios-admin.component.scss',
  template: `
    <section class="page">

      <h1>Comercios afiliados</h1>
      <p class="lead">Gestioná las altas, bajas y convenios con marcas aliadas.</p>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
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
              <label for="foto">Foto (opcional)</label>
              @if (fotoPreviewUrl(); as preview) {
                <div class="foto-preview">
                  <img [src]="preview" alt="Vista previa de la foto del comercio" />
                  <button class="btn ghost sm" type="button" [disabled]="guardando()" (click)="quitarFoto()">
                    <app-icon [node]="icons.trash2" [size]="14" /> Quitar foto
                  </button>
                </div>
              }
              <input #fotoInput id="foto" type="file" accept="image/*" (change)="onFotoElegida($event)" />
              <span class="ayuda-campo">Una sola foto por comercio, o su logo (JPG o PNG, hasta 5MB). Subir una nueva reemplaza la anterior.</span>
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
            <div class="table-wrap acotado">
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
                        @if (comercio.fotoUrl) {
                          <img class="foto-tabla" [src]="comercio.fotoUrl" [alt]="'Foto de ' + comercio.nombre" />
                        }
                        <br /><span class="muted detalle">{{ comercio.descripcion }}</span>
                      </td>
                      <td>{{ nombreCategoria(comercio.categoria) }}</td>
                      <td>{{ comercio.beneficio }}</td>
                      <td>
                        <span class="badge" [class.ok]="comercio.activo" [class.warn]="!comercio.activo">
                          {{ comercio.activo ? 'Activo' : 'Oculto' }}
                        </span>
                      </td>
                      <td>
                        <div class="acciones">
                          <button class="btn ghost sm" type="button" [disabled]="eliminandoId() === comercio.id" (click)="editar(comercio)">
                            Editar
                          </button>
                          <button class="btn danger sm" type="button" [disabled]="eliminandoId() === comercio.id" (click)="eliminar(comercio)">
                            @if (eliminandoId() === comercio.id) {
                              <span class="spinner" aria-hidden="true"></span>
                            }
                            Borrar
                          </button>
                        </div>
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
          <li>El catálogo se ordena solo, alfabéticamente.</li>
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
  protected readonly icons = icons;
  private readonly fotoInput = viewChild<ElementRef<HTMLInputElement>>('fotoInput');

  readonly comercios = signal<Comercio[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly eliminandoId = signal<string | null>(null);
  readonly error = signal('');
  readonly editandoId = signal<string | null>(null);

  /** Foto recién elegida en el input, pendiente de subir al guardar. */
  private fotoSeleccionada: File | null = null;
  /** Se pidió quitar la foto ya guardada (solo tiene sentido editando un comercio existente). */
  private quitarFotoAlGuardar = false;
  /** URL para el <img> de vista previa: la del archivo recién elegido, o la ya guardada. */
  readonly fotoPreviewUrl = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    categoria: ['gimnasio' as Comercio['categoria'], Validators.required],
    descripcion: [''],
    beneficio: ['', Validators.required],
    direccion: [''],
    contacto: [''],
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
    });
    this.limpiarSeleccionDeFoto();
    this.limpiarInputNativo();
    this.fotoPreviewUrl.set(comercio.fotoUrl);
  }

  cancelar(): void {
    this.editandoId.set(null);
    this.form.reset({
      categoria: 'gimnasio',
      descripcion: '',
      direccion: '',
      contacto: '',
    });
    this.limpiarSeleccionDeFoto();
    this.limpiarInputNativo();
    this.fotoPreviewUrl.set(null);
  }

  /** Se eligió un archivo nuevo en el input: se previsualiza local, sin subirlo todavía. */
  onFotoElegida(evento: Event): void {
    const archivo = (evento.target as HTMLInputElement).files?.[0] ?? null;
    this.limpiarSeleccionDeFoto();
    if (!archivo) return;

    // Mismo tope que valida la Cloud Function "subirFoto" (functions/src/fotos.ts):
    // avisar acá evita mandar un archivo grande entero para que lo rechacen del otro lado.
    if (archivo.size > MAX_BYTES_FOTO) {
      this.alerts.error('La imagen no puede pesar más de 5MB.');
      this.limpiarInputNativo();
      return;
    }

    this.fotoSeleccionada = archivo;
    this.fotoPreviewUrl.set(URL.createObjectURL(archivo));
  }

  /** Quita la foto de la vista previa; si el comercio ya tenía una guardada, se borra al guardar. */
  quitarFoto(): void {
    this.limpiarSeleccionDeFoto();
    this.limpiarInputNativo();
    this.quitarFotoAlGuardar = true;
    this.fotoPreviewUrl.set(null);
  }

  private limpiarSeleccionDeFoto(): void {
    // La preview de un archivo recién elegido es un blob local (URL.createObjectURL): hay
    // que liberarlo a mano o el navegador lo mantiene en memoria para siempre.
    if (this.fotoSeleccionada) URL.revokeObjectURL(this.fotoPreviewUrl() ?? '');
    this.fotoSeleccionada = null;
    this.quitarFotoAlGuardar = false;
  }

  /**
   * El input de archivo no está atado al form (no hay formControlName): sin esto, seguía
   * mostrando el nombre del archivo elegido aunque ya se guardó, se canceló o se pasó a
   * editar otro comercio.
   */
  private limpiarInputNativo(): void {
    const input = this.fotoInput()?.nativeElement;
    if (input) input.value = '';
  }

  async guardar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;

    this.guardando.set(true);
    this.error.set('');

    try {
      const valores = this.form.getRawValue();
      // Siempre visible: no hay forma de ocultarlo desde acá, ni al crear ni al editar (si
      // alguno había quedado oculto de antes, esto lo vuelve a mostrar).
      const datos = { ...valores, activo: true };

      const id = this.editandoId();
      const nombre = datos.nombre;
      const idFinal = id ?? (await this.comercioService.crear({ ...datos, fotoUrl: null }));
      if (id) await this.comercioService.actualizar(id, datos);

      // La foto se maneja aparte: recién acá existe el id, si el comercio es nuevo.
      if (this.fotoSeleccionada) {
        await this.comercioService.subirFoto(idFinal, this.fotoSeleccionada);
      } else if (this.quitarFotoAlGuardar) {
        await this.comercioService.borrarFoto(idFinal);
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
    if (this.eliminandoId()) return;
    const confirmado = await this.alerts.confirmar(
      `¿Borrar "${comercio.nombre}" del catálogo de comercios afiliados?`,
      { textoConfirmar: 'Borrar' },
    );
    if (!confirmado) return;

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
