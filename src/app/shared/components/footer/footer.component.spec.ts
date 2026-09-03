import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let fixture: ComponentFixture<FooterComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
  });

  function linkConTexto(texto: string): HTMLAnchorElement | undefined {
    const links: HTMLAnchorElement[] = fixture.nativeElement.querySelectorAll('a');
    return [...links].find((a) => a.textContent?.trim().includes(texto));
  }

  it('se crea correctamente', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('el logo lleva al inicio', () => {
    const logo: HTMLAnchorElement = fixture.nativeElement.querySelector('a.brand');
    expect(logo.getAttribute('href')).toBe('/');
  });

  it('el link de soporte apunta a /soporte', () => {
    const link = linkConTexto('Soporte técnico');
    expect(link?.getAttribute('href')).toBe('/soporte');
  });

  it('los links de "Explorar" van al inicio con el fragmento de cada sección', () => {
    expect(linkConTexto('Cómo funciona')?.getAttribute('href')).toBe('/#como-funciona');
    expect(linkConTexto('Niveles')?.getAttribute('href')).toBe('/#niveles');
    expect(linkConTexto('Beneficios')?.getAttribute('href')).toBe('/#beneficios');
  });

  describe('irASeccion', () => {
    // El footer vive en todas las páginas: routerLink+fragment alcanza para llegar a "/" y
    // scrollear desde otra pantalla (anchorScrolling en app.config.ts), pero si ya se está
    // en "/" el router ignora la navegación por ser a la misma URL y nunca dispara el
    // scroll. Bug real: los links del footer no hacían nada estando ya en el inicio.
    it('si la sección existe en esta página (ya se está en el inicio), scrollea a mano y cancela la navegación', () => {
      const seccion = document.createElement('div');
      seccion.id = 'niveles';
      const scrollIntoViewMock = vi.fn();
      seccion.scrollIntoView = scrollIntoViewMock;
      document.body.appendChild(seccion);

      try {
        const evento = new Event('click', { cancelable: true });
        const preventDefaultSpy = vi.spyOn(evento, 'preventDefault');

        fixture.componentInstance.irASeccion('niveles', evento);

        expect(preventDefaultSpy).toHaveBeenCalled();
        expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
      } finally {
        seccion.remove();
      }
    });

    it('si la sección no existe en esta página (se está en otra ruta), deja que el routerLink navegue', () => {
      const evento = new Event('click', { cancelable: true });
      const preventDefaultSpy = vi.spyOn(evento, 'preventDefault');

      fixture.componentInstance.irASeccion('seccion-inexistente', evento);

      expect(preventDefaultSpy).not.toHaveBeenCalled();
    });
  });

  it('el link a la tienda abre en una pestaña nueva', () => {
    const link = linkConTexto('Tienda online');
    expect(link?.getAttribute('href')).toBe('https://www.sharkstucuman.com.ar');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('muestra los cuatro links de redes sociales, todos activos', () => {
    const activos: HTMLAnchorElement[] = fixture.nativeElement.querySelectorAll('a.social-link');
    expect(activos.length).toBe(4);
    expect(fixture.nativeElement.querySelector('.social-link.is-pending')).toBeFalsy();
  });

  it('el link de WhatsApp abre el chat con el número del club en una pestaña nueva', () => {
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a[aria-label="WhatsApp de Sharks Tucumán"]');
    expect(link?.getAttribute('href')).toBe('https://wa.me/5493813038697');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('muestra el año actual en el copyright', () => {
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain(`© ${new Date().getFullYear()} Club Sharks`);
  });

  it('Privacidad y Términos llevan a sus páginas legales, sin la palabra "pendiente"', () => {
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).not.toContain('pendiente');
    expect(linkConTexto('Privacidad')?.getAttribute('href')).toBe('/privacidad');
    expect(linkConTexto('Términos')?.getAttribute('href')).toBe('/terminos');
  });
});
