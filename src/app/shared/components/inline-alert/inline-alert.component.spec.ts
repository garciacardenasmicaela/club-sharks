import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InlineAlertComponent } from './inline-alert.component';

describe('InlineAlertComponent', () => {
  let fixture: ComponentFixture<InlineAlertComponent>;

  function parrafo(): HTMLParagraphElement {
    return fixture.nativeElement.querySelector('p.alert');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [InlineAlertComponent] });
    fixture = TestBed.createComponent(InlineAlertComponent);
    fixture.detectChanges();
  });

  it('se crea correctamente', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('por default (error) tiene la clase "error" y role="alert" — asertivo, para que un lector de pantalla lo anuncie enseguida', () => {
    expect(parrafo().classList.contains('alert')).toBe(true);
    expect(parrafo().classList.contains('error')).toBe(true);
    expect(parrafo().getAttribute('role')).toBe('alert');
  });

  it('tipo="ok" tiene la clase "ok" y role="status" — informa sin interrumpir', () => {
    fixture.componentRef.setInput('tipo', 'ok');
    fixture.detectChanges();

    expect(parrafo().classList.contains('ok')).toBe(true);
    expect(parrafo().classList.contains('error')).toBe(false);
    expect(parrafo().getAttribute('role')).toBe('status');
  });

  it('tipo="info" tiene la clase "info" y role="status"', () => {
    fixture.componentRef.setInput('tipo', 'info');
    fixture.detectChanges();

    expect(parrafo().classList.contains('info')).toBe(true);
    expect(parrafo().getAttribute('role')).toBe('status');
  });
});
