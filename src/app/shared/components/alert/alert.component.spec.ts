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
});
