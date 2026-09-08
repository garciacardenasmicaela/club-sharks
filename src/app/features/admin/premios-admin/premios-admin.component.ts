import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Reward } from '../../../core/models/reward.model';
import { AlertService } from '../../../core/services/alert.service';
import { RewardService } from '../../../core/services/reward.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';

/** Mismo tope que valida la Cloud Function "subirFoto" (functions/src/fotos.ts). */
const MAX_BYTES_FOTO = 5 * 1024 * 1024;

/**
 * Catálogo de premios.
 *
 * Los costos en créditos se cargan acá, así el dueño los ajusta sin que haya que tocar el
 * código ni volver a desplegar.
 */
@Component({
  selector: 'app-premios-admin',
  imports: [DecimalPipe, ReactiveFormsModule, InlineAlertComponent, IconComponent],
  styleUrl: './premios-admin.component.scss',
  template: `
    <section class="page">

      <h1>Premios</h1>
      <p class="lead">Definí qué se puede canjear y cuántos créditos cuesta.</p>

      @if (error()) {
        <app-inline-alert>{{ error() }}</app-inline-alert>
      }

      <div class="grid columnas">
        <article class="card">
          <h2>{{ editandoId() ? 'Editar premio' : 'Nuevo premio' }}</h2>

          <form [formGroup]="form" (ngSubmit)="guardar()">
            <div class="field">
              <label for="nombre">Nombre</label>
              <input id="nombre" formControlName="nombre" placeholder="Gorra de la marca" />
              @if (invalido('nombre')) {
                <span class="error">Ingresá el nombre del premio.</span>
              }
            </div>

            <div class="field">
              <label for="foto">Foto (opcional)</label>
              @if (fotoPreviewUrl(); as preview) {
                <div class="foto-preview">
                  <img [src]="preview" alt="Vista previa de la foto del premio" />
                  <button class="btn ghost sm" type="button" [disabled]="guardando()" (click)="quitarFoto()">
                    <app-icon [node]="icons.trash2" [size]="14" /> Quitar foto
                  </button>
                </div>
              }
              <input #fotoInput id="foto" type="file" accept="image/*" (change)="onFotoElegida($event)" />
              <span class="ayuda-campo">Una sola foto por premio (JPG o PNG, hasta 5MB). Subir una nueva reemplaza la anterior.</span>
            </div>

            <div class="field">
              <label for="descripcion">Descripción</label>
              <textarea id="descripcion" formControlName="descripcion"></textarea>
            </div>

            <div class="field">
              <label for="costoPuntos">Costo en créditos</label>
              <input id="costoPuntos" type="number" formControlName="costoPuntos" min="1" />
              @if (invalido('costoPuntos')) {
                <span class="error">Ingresá un costo de al menos 1 crédito.</span>
              }
            </div>

            <div class="field">
              <label for="stock">Stock (vacío = ilimitado)</label>
              <input id="stock" type="number" formControlName="stock" min="0" />
              @if (invalido('stock')) {
                <span class="error">El stock no puede ser negativo.</span>
              }
            </div>

            <div class="row">
              <button class="btn" type="submit" [disabled]="form.invalid || guardando()">
                @if (guardando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ guardando() ? 'Guardando…' : editandoId() ? 'Guardar cambios' : 'Crear premio' }}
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
          } @else if (premios().length === 0) {
            <div class="empty vacio">
              <p>Todavía no cargaste premios.</p>
              <button class="btn ghost" type="button" [disabled]="sembrando()" (click)="sembrar()">
                @if (sembrando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ sembrando() ? 'Cargando…' : 'Cargar catálogo de ejemplo' }}
              </button>
            </div>
          } @else {
            <div class="table-wrap acotado">
              <table>
                <thead>
                  <tr>
                    <th>Premio</th>
                    <th class="derecha">Créditos</th>
                    <th>Stock</th>
                    <th>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (premio of premios(); track premio.id) {
                    <tr>
                      <td>
                        <strong>{{ premio.nombre }}</strong>
                        @if (premio.fotoUrl) {
                          <img class="foto-tabla" [src]="premio.fotoUrl" [alt]="'Foto de ' + premio.nombre" />
                        }
                        <br /><span class="muted detalle">{{ premio.descripcion }}</span>
                      </td>
                      <td class="derecha">{{ premio.costoPuntos | number: '1.0-0' }}</td>
                      <td>{{ premio.stock === null ? 'Ilimitado' : premio.stock }}</td>
                      <td>
                        <span class="badge" [class.ok]="premio.activo" [class.warn]="!premio.activo">
                          {{ premio.activo ? 'Activo' : 'Oculto' }}
                        </span>
                      </td>
                      <td>
                        <div class="acciones">
                          <button class="btn ghost sm" type="button" [disabled]="eliminandoId() === premio.id" (click)="editar(premio)">
                            Editar
                          </button>
                          <button class="btn danger sm" type="button" [disabled]="eliminandoId() === premio.id" (click)="eliminar(premio)">
                            @if (eliminandoId() === premio.id) {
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
          <li>Cargá acá los premios que los socios pueden canjear con sus créditos.</li>
          <li>Dejá "Stock" vacío para que sea ilimitado.</li>
          <li>El catálogo se ordena solo, del premio más barato al más caro.</li>
          <li>"Cargar catálogo de ejemplo" sirve para arrancar rápido con premios típicos.</li>
        </ul>
      </div>
    </section>
  `,
})
export class PremiosAdminComponent {
  private readonly fb = inject(FormBuilder);
  private readonly rewards = inject(RewardService);
  private readonly alerts = inject(AlertService);
  protected readonly icons = icons;
  private readonly fotoInput = viewChild<ElementRef<HTMLInputElement>>('fotoInput');
  readonly premios = signal<Reward[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly sembrando = signal(false);
  readonly eliminandoId = signal<string | null>(null);
  readonly error = signal('');
  readonly editandoId = signal<string | null>(null);

  /** Foto recién elegida en el input, pendiente de subir al guardar. */
  private fotoSeleccionada: File | null = null;
  /** Se pidió quitar la foto ya guardada (solo tiene sentido editando un premio existente). */
  private quitarFotoAlGuardar = false;
  /** URL para el <img> de vista previa: la del archivo recién elegido, o la ya guardada. */
  readonly fotoPreviewUrl = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    descripcion: [''],
    costoPuntos: [1000, [Validators.required, Validators.min(1)]],
    stock: [null as number | null, Validators.min(0)],
  });

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.premios.set(await this.rewards.listar());
    } catch (error) {
      this.error.set(mensajeDeError(error));
    } finally {
      this.cargando.set(false);
    }
  }

  invalido(campo: string): boolean {
    const control: AbstractControl | null = this.form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  editar(premio: Reward): void {
    this.editandoId.set(premio.id);
    this.form.setValue({
      nombre: premio.nombre,
      descripcion: premio.descripcion,
      costoPuntos: premio.costoPuntos,
      stock: premio.stock,
    });
    this.limpiarSeleccionDeFoto();
    this.limpiarInputNativo();
    this.fotoPreviewUrl.set(premio.fotoUrl);
  }

  cancelar(): void {
    this.editandoId.set(null);
    this.form.reset({ costoPuntos: 1000, stock: null });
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

  /** Quita la foto de la vista previa; si el premio ya tenía una guardada, se borra al guardar. */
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
   * editar otro premio.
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
      const datos = {
        ...valores,
        // El input vacío llega como cadena o null; ambos significan stock ilimitado.
        stock: valores.stock === null || (valores.stock as unknown) === '' ? null : Number(valores.stock),
        costoPuntos: Number(valores.costoPuntos),
        // Siempre visible: no hay forma de ocultarlo desde acá, ni al crear ni al editar
        // (si alguno había quedado oculto de antes, esto lo vuelve a mostrar).
        activo: true,
      };

      const id = this.editandoId();
      const nombre = datos.nombre;
      const idFinal = id ?? (await this.rewards.crear({ ...datos, fotoUrl: null }));
      if (id) await this.rewards.actualizar(id, datos);

      // La foto se maneja aparte: recién acá existe el id, si el premio es nuevo.
      if (this.fotoSeleccionada) {
        await this.rewards.subirFoto(idFinal, this.fotoSeleccionada);
      } else if (this.quitarFotoAlGuardar) {
        await this.rewards.borrarFoto(idFinal);
      }

      this.cancelar();
      await this.cargar();
      this.alerts.ok(id ? `"${nombre}" fue actualizado.` : `"${nombre}" fue creado.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.guardando.set(false);
    }
  }

  /** Carga los premios de ejemplo del pliego, para no arrancar con el catálogo vacío. */
  async sembrar(): Promise<void> {
    if (this.sembrando()) return;
    this.sembrando.set(true);
    this.error.set('');

    try {
      await this.rewards.sembrarSugeridos();
      await this.cargar();
      this.alerts.ok('Catálogo de ejemplo cargado.');
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar.');
    } finally {
      this.sembrando.set(false);
    }
  }

  async eliminar(premio: Reward): Promise<void> {
    if (this.eliminandoId()) return;
    const confirmado = await this.alerts.confirmar(`¿Borrar "${premio.nombre}" del catálogo?`, {
      textoConfirmar: 'Borrar',
    });
    if (!confirmado) return;

    this.eliminandoId.set(premio.id);
    this.error.set('');
    try {
      await this.rewards.eliminar(premio.id);
      if (this.editandoId() === premio.id) this.cancelar();
      await this.cargar();
      this.alerts.ok(`"${premio.nombre}" fue borrado del catálogo.`);
    } catch (error) {
      this.alerts.error(mensajeDeError(error), 'Avisale a soporte antes de reintentar el borrado.');
    } finally {
      this.eliminandoId.set(null);
    }
  }
}
