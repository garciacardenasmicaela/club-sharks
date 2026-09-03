import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AlertService } from '../../../core/services/alert.service';
import { AlertComponent } from './alert.component';

describe('AlertComponent', () => {
  let fixture: ComponentFixture<AlertComponent>;
  let servicio: AlertService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlertComponent],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(AlertComponent);
    servicio = TestBed.inject(AlertService);
    fixture.detectChanges();
  });

  function caja(): HTMLElement | null {
    return fixture.nativeElement.querySelector('.app-alert-box');
  }

  it('no muestra nada mientras no hay ningún pedido', () => {
    expect(fixture.nativeElement.querySelector('.app-alert-backdrop')).toBeFalsy();
  });

  it('un pedido ok muestra el mensaje y el tilde, sin botón de soporte', () => {
    servicio.ok('Compra registrada.');
    fixture.detectChanges();

    expect(caja()?.textContent).toContain('Compra registrada.');
    expect(fixture.nativeElement.querySelector('.app-alert-icon.is-error')).toBeFalsy();
    expect(fixture.nativeElement.querySelector('a[href="/soporte"]')).toBeFalsy();
  });

  it('un pedido error muestra el mensaje, la sugerencia y el link a soporte', () => {
    servicio.error('No se pudo acreditar.', 'Ajustá los puntos a mano mientras tanto.');
    fixture.detectChanges();

    expect(caja()?.textContent).toContain('No se pudo acreditar.');
    expect(caja()?.textContent).toContain('Ajustá los puntos a mano mientras tanto.');
    expect(fixture.nativeElement.querySelector('.app-alert-icon.is-error')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('a[href="/soporte"]')).toBeTruthy();
  });

  it('el botón OK cierra el alert', () => {
    servicio.ok('Listo.');
    fixture.detectChanges();

    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.app-alert-acciones button');
    boton.click();
    fixture.detectChanges();

    expect(servicio.pedido()).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-alert-backdrop')).toBeFalsy();
  });

  it('clickear el fondo cierra el alert, clickear adentro de la caja no', () => {
    servicio.ok('Listo.');
    fixture.detectChanges();

    caja()!.click();
    fixture.detectChanges();
    expect(servicio.pedido()).not.toBeNull();

    fixture.nativeElement.querySelector('.app-alert-backdrop').click();
    fixture.detectChanges();
    expect(servicio.pedido()).toBeNull();
  });

  it('Escape cierra el alert', () => {
    servicio.ok('Listo.');
    fixture.detectChanges();

    fixture.componentInstance.alEscape();

    expect(servicio.pedido()).toBeNull();
  });

  describe('pedido tipo confirmar', () => {
    it('muestra Cancelar y el botón de confirmar (con texto por default), sin botón de soporte', () => {
      const promesa = servicio.confirmar('¿Borrar definitivamente a Ana Test?');
      fixture.detectChanges();

      expect(caja()?.textContent).toContain('¿Borrar definitivamente a Ana Test?');
      expect(caja()?.textContent).toContain('Cancelar');
      expect(caja()?.textContent).toContain('Confirmar');
      expect(fixture.nativeElement.querySelector('a[href="/soporte"]')).toBeFalsy();

      servicio.cerrar();
      return promesa;
    });

    it('usa el texto de confirmar que le pasen, en vez de "Confirmar"', () => {
      const promesa = servicio.confirmar('¿Borrar?', { textoConfirmar: 'Borrar para siempre' });
      fixture.detectChanges();

      expect(caja()?.textContent).toContain('Borrar para siempre');

      servicio.cerrar();
      return promesa;
    });

    it('el botón que confirma resuelve la promesa en true y cierra', async () => {
      const promesa = servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      const botonConfirmar: HTMLButtonElement = fixture.nativeElement.querySelector('.is-danger');
      botonConfirmar.click();
      fixture.detectChanges();

      expect(await promesa).toBe(true);
      expect(servicio.pedido()).toBeNull();
    });

    it('Cancelar resuelve la promesa en false', async () => {
      const promesa = servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      const botonCancelar: HTMLButtonElement = fixture.nativeElement.querySelector('.secondary-action');
      botonCancelar.click();

      expect(await promesa).toBe(false);
    });

    it('clickear el fondo también resuelve false, no true', async () => {
      const promesa = servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      fixture.nativeElement.querySelector('.app-alert-backdrop').click();

      expect(await promesa).toBe(false);
    });

    it('Escape también resuelve false, no true', async () => {
      const promesa = servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      fixture.componentInstance.alEscape();

      expect(await promesa).toBe(false);
    });

    it('el foco por default va al botón Cancelar, no al que confirma', () => {
      servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      const botonCancelar: HTMLButtonElement = fixture.nativeElement.querySelector('.secondary-action');
      const focusSpy = vi.spyOn(botonCancelar, 'focus');

      // El effect() de foco corre de nuevo con cualquier cambio de signal — alcanza con
      // provocar uno (acá, el propio detectChanges ya lo disparó al crear el pedido, pero
      // el spy recién se instaló después; fuerza un nuevo tick reasignando el mismo pedido).
      servicio.confirmar('¿Seguro?');
      fixture.detectChanges();

      expect(focusSpy).toHaveBeenCalled();
    });
  });
});
