import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SelectorFechaComponent } from './selector-fecha.component';

describe('SelectorFechaComponent', () => {
  let fixture: ComponentFixture<SelectorFechaComponent>;
  let component: SelectorFechaComponent;
  let onChange: ReturnType<typeof vi.fn<(valor: string) => void>>;
  let onTouched: ReturnType<typeof vi.fn<() => void>>;

  // Fecha de "hoy" fija para que el test no dependa del día real en que corre.
  const HOY = new Date(2026, 8, 3); // 3 de septiembre de 2026 (los meses de Date son 0-index)

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(HOY);

    TestBed.configureTestingModule({ imports: [SelectorFechaComponent] });
    fixture = TestBed.createComponent(SelectorFechaComponent);
    component = fixture.componentInstance;
    onChange = vi.fn<(valor: string) => void>();
    onTouched = vi.fn<() => void>();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function seleccionar(select: HTMLSelectElement, valor: string): void {
    select.value = valor;
    select.dispatchEvent(new Event('change'));
  }

  function selects(): { dia: HTMLSelectElement; mes: HTMLSelectElement; anio: HTMLSelectElement } {
    const [dia, mes, anio] = fixture.nativeElement.querySelectorAll('select');
    return { dia, mes, anio };
  }

  it('se crea con los tres campos vacíos', () => {
    expect(component.dia()).toBe('');
    expect(component.mes()).toBe('');
    expect(component.anio()).toBe('');
  });

  it('writeValue(null) deja los tres campos vacíos', () => {
    component.writeValue('1990-05-12');
    component.writeValue(null);
    expect(component.dia()).toBe('');
    expect(component.mes()).toBe('');
    expect(component.anio()).toBe('');
  });

  it('writeValue con una fecha ISO desglosa día/mes/año', () => {
    component.writeValue('1990-05-12');
    expect(component.anio()).toBe('1990');
    expect(component.mes()).toBe('05');
    expect(component.dia()).toBe('12');
  });

  it('elegir los tres campos emite la fecha ISO completa', () => {
    const { dia, mes, anio } = selects();
    seleccionar(anio, '1990');
    seleccionar(mes, '05');
    seleccionar(dia, '12');
    expect(onChange).toHaveBeenLastCalledWith('1990-05-12');
  });

  it('con solo uno o dos campos elegidos, no emite una fecha (para que el required del form no la dé por válida)', () => {
    const { anio, mes } = selects();
    seleccionar(anio, '1990');
    expect(onChange).toHaveBeenLastCalledWith('');
    seleccionar(mes, '05');
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('el año va de hoy hacia atrás 100 años, sin años futuros', () => {
    const anios = component.aniosDisponibles();
    expect(anios[0]).toBe(2026);
    expect(anios[anios.length - 1]).toBe(1926);
    expect(anios).not.toContain(2027);
  });

  it('si se elige el año actual, los meses futuros a hoy no aparecen', () => {
    component.anio.set('2026');
    const meses = component.mesesDisponibles();
    expect(meses.some((m) => m.valor === '09')).toBe(true); // septiembre: mes actual
    expect(meses.some((m) => m.valor === '10')).toBe(false); // octubre: futuro
  });

  it('con un año que no es el actual, aparecen los 12 meses', () => {
    component.anio.set('1990');
    expect(component.mesesDisponibles().length).toBe(12);
  });

  it('si año y mes son los actuales, los días posteriores a hoy no aparecen', () => {
    component.anio.set('2026');
    component.mes.set('09');
    const dias = component.diasDisponibles();
    expect(dias).toContain(3); // hoy
    expect(dias).not.toContain(4);
  });

  it('en un mes/año que no es el actual, aparecen todos los días de ese mes', () => {
    component.anio.set('1990');
    component.mes.set('02'); // febrero 1990, no bisiesto: 28 días
    expect(component.diasDisponibles().length).toBe(28);
  });

  it('bisiesto: febrero de un año bisiesto tiene 29 días disponibles', () => {
    component.anio.set('1992');
    component.mes.set('02');
    expect(component.diasDisponibles().length).toBe(29);
  });

  it('si el día elegido ya no existe al cambiar de mes, se recorta al último día válido en vez de dejar una fecha imposible', () => {
    const { dia, mes, anio } = selects();
    seleccionar(anio, '1990');
    seleccionar(mes, '01'); // enero: 31 días
    seleccionar(dia, '31');
    seleccionar(mes, '02'); // vuelve a cambiar a febrero (28 días en 1990)
    expect(component.dia()).toBe('28');
    expect(onChange).toHaveBeenLastCalledWith('1990-02-28');
  });

  it('setDisabledState deshabilita los tres selects', () => {
    component.setDisabledState(true);
    fixture.detectChanges();
    const { dia, mes, anio } = selects();
    expect(dia.disabled).toBe(true);
    expect(mes.disabled).toBe(true);
    expect(anio.disabled).toBe(true);
  });

  it('el blur de cualquier campo avisa al form que el control fue tocado', () => {
    const { dia } = selects();
    dia.dispatchEvent(new Event('blur'));
    expect(onTouched).toHaveBeenCalled();
  });
});
