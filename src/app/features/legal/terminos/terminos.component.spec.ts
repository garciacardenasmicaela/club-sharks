import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TerminosComponent } from './terminos.component';

describe('TerminosComponent', () => {
  let fixture: ComponentFixture<TerminosComponent>;

  afterEach(() => {
    document.body.classList.remove('tema-portal');
  });

  function crear(): void {
    fixture = TestBed.createComponent(TerminosComponent);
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
    expect(texto).toContain('Términos y Condiciones de Uso');
    for (let n = 1; n <= 5; n++) {
      expect(texto).toContain(`${n}.`);
    }
  });

  it('menciona las tres sucursales de retiro de premios', () => {
    crear();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('San Juan 674');
    expect(texto).toContain('Av. Aconquija 2127');
    expect(texto).toContain('Dr. Nicolás Avellaneda 73');
  });
});
