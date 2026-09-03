import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PrivacidadComponent } from './privacidad.component';

describe('PrivacidadComponent', () => {
  let fixture: ComponentFixture<PrivacidadComponent>;

  afterEach(() => {
    document.body.classList.remove('tema-portal');
  });

  function crear(): void {
    fixture = TestBed.createComponent(PrivacidadComponent);
    fixture.detectChanges();
  }

  it('se crea correctamente', () => {
    crear();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('aplica el tema tema-portal al body', () => {
    crear();
    expect(document.body.classList.contains('tema-portal')).toBe(true);
  });

  it('muestra el título y las cinco secciones numeradas', () => {
    crear();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Política de Privacidad');
    for (let n = 1; n <= 5; n++) {
      expect(texto).toContain(`${n}.`);
    }
  });

  it('menciona la Ley 25.326 y los derechos ARCO', () => {
    crear();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('25.326');
    expect(texto).toContain('Derechos ARCO');
  });

  it('no expone ningún correo personal, solo el canal de Soporte', () => {
    crear();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    expect(texto).toContain('formulario oficial de Soporte');
  });
});
