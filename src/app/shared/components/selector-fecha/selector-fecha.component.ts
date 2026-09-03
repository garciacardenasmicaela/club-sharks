import { Component, computed, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

const MESES = [
  { valor: '01', nombre: 'Enero' },
  { valor: '02', nombre: 'Febrero' },
  { valor: '03', nombre: 'Marzo' },
  { valor: '04', nombre: 'Abril' },
  { valor: '05', nombre: 'Mayo' },
  { valor: '06', nombre: 'Junio' },
  { valor: '07', nombre: 'Julio' },
  { valor: '08', nombre: 'Agosto' },
  { valor: '09', nombre: 'Septiembre' },
  { valor: '10', nombre: 'Octubre' },
  { valor: '11', nombre: 'Noviembre' },
  { valor: '12', nombre: 'Diciembre' },
] as const;

function diasEnMes(mes: number, anio: number): number {
  // Día 0 del mes siguiente = último día del mes pedido (truco estándar de Date).
  return new Date(anio, mes, 0).getDate();
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Fecha de nacimiento como tres <select> (día/mes/año) en vez de un <input type="date">.
 *
 * El nativo obliga a escribir la fecha a mano en un campito angosto — reportado como
 * incómodo, sobre todo en el teléfono. Con tres desplegables, en mobile cada uno abre la
 * rueda nativa de selección del sistema operativo, mucho más rápida que tipear.
 *
 * ControlValueAccessor: se integra a un formulario reactivo con formControlName tal cual
 * un input nativo — el form sigue viendo un string ISO 'AAAA-MM-DD', el desglose en tres
 * campos es un detalle interno de este componente.
 */
@Component({
  selector: 'app-selector-fecha',
  styleUrl: './selector-fecha.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SelectorFechaComponent),
      multi: true,
    },
  ],
  template: `
    <div class="selector-fecha">
      <select
        class="selector-fecha-campo"
        aria-label="Día de nacimiento"
        [disabled]="disabled()"
        [value]="dia()"
        (change)="cambiarDia($event)"
        (blur)="alTocar()"
      >
        <option value="">Día</option>
        @for (d of diasDisponibles(); track d) {
          <option [value]="dosDigitos(d)">{{ d }}</option>
        }
      </select>
      <select
        class="selector-fecha-campo"
        aria-label="Mes de nacimiento"
        [disabled]="disabled()"
        [value]="mes()"
        (change)="cambiarMes($event)"
        (blur)="alTocar()"
      >
        <option value="">Mes</option>
        @for (m of mesesDisponibles(); track m.valor) {
          <option [value]="m.valor">{{ m.nombre }}</option>
        }
      </select>
      <select
        class="selector-fecha-campo"
        aria-label="Año de nacimiento"
        [disabled]="disabled()"
        [value]="anio()"
        (change)="cambiarAnio($event)"
        (blur)="alTocar()"
      >
        <option value="">Año</option>
        @for (a of aniosDisponibles(); track a) {
          <option [value]="a">{{ a }}</option>
        }
      </select>
    </div>
  `,
})
export class SelectorFechaComponent implements ControlValueAccessor {
  private readonly hoy = new Date();
  private readonly anioActual = this.hoy.getFullYear();
  private readonly mesActual = this.hoy.getMonth() + 1;
  private readonly diaActual = this.hoy.getDate();

  protected readonly dosDigitos = dosDigitos;

  readonly dia = signal('');
  readonly mes = signal('');
  readonly anio = signal('');
  readonly disabled = signal(false);

  private onChange: (valor: string) => void = () => {};
  private onTouched: () => void = () => {};

  /** No se puede nacer en el futuro: el año tope de acá abajo ya limita la fecha a "hoy o
   *  antes", así que ni el día ni el mes necesitan un tope propio salvo cuando el año
   *  elegido es justo el actual. */
  readonly aniosDisponibles = computed(() => {
    const lista: number[] = [];
    for (let a = this.anioActual; a >= this.anioActual - 100; a--) lista.push(a);
    return lista;
  });

  readonly mesesDisponibles = computed(() => {
    const anio = Number(this.anio());
    if (anio !== this.anioActual) return MESES;
    return MESES.filter((m) => Number(m.valor) <= this.mesActual);
  });

  readonly diasDisponibles = computed(() => {
    const anio = Number(this.anio());
    const mes = Number(this.mes());
    let tope = anio && mes ? diasEnMes(mes, anio) : 31;
    if (anio === this.anioActual && mes === this.mesActual) tope = Math.min(tope, this.diaActual);
    const lista: number[] = [];
    for (let d = 1; d <= tope; d++) lista.push(d);
    return lista;
  });

  writeValue(valor: string | null): void {
    if (!valor) {
      this.dia.set('');
      this.mes.set('');
      this.anio.set('');
      return;
    }
    const [anio, mes, dia] = valor.split('-');
    this.anio.set(anio ?? '');
    this.mes.set(mes ?? '');
    this.dia.set(dia ?? '');
  }

  registerOnChange(fn: (valor: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  cambiarDia(evento: Event): void {
    this.dia.set((evento.target as HTMLSelectElement).value);
    this.emitir();
  }

  cambiarMes(evento: Event): void {
    this.mes.set((evento.target as HTMLSelectElement).value);
    // Si el día ya elegido no existe en el mes/año nuevo (ej. 31 de un mes de 30), se
    // recorta solo en vez de dejar guardada una fecha imposible.
    this.ajustarDiaSiHaceFalta();
    this.emitir();
  }

  cambiarAnio(evento: Event): void {
    this.anio.set((evento.target as HTMLSelectElement).value);
    this.ajustarDiaSiHaceFalta();
    this.emitir();
  }

  alTocar(): void {
    this.onTouched();
  }

  private ajustarDiaSiHaceFalta(): void {
    const disponibles = this.diasDisponibles();
    const diaActual = Number(this.dia());
    if (diaActual && !disponibles.includes(diaActual)) {
      this.dia.set(disponibles.length ? dosDigitos(disponibles[disponibles.length - 1]) : '');
    }
  }

  private emitir(): void {
    const dia = this.dia();
    const mes = this.mes();
    const anio = this.anio();
    this.onChange(dia && mes && anio ? `${anio}-${mes}-${dia}` : '');
  }
}
