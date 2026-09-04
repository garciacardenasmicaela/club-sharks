import { TestBed } from '@angular/core/testing';
import { ScrollService } from './scroll.service';

describe('ScrollService', () => {
  let service: ScrollService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ScrollService);
  });

  it('sin Lenis registrado, cae a scrollIntoView nativo', () => {
    const seccion = document.createElement('div');
    seccion.id = 'seccion-test';
    const scrollIntoViewMock = vi.fn();
    seccion.scrollIntoView = scrollIntoViewMock;
    document.body.appendChild(seccion);

    try {
      expect(service.scrollToId('seccion-test')).toBe(true);
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    } finally {
      seccion.remove();
    }
  });

  it('sin el elemento en la página, devuelve false y no hace nada', () => {
    expect(service.scrollToId('no-existe')).toBe(false);
  });

  /**
   * Bug real: `html { scroll-padding-top: var(--sk-header-height) }` (styles.scss) ya le
   * resta esos 88px al destino porque Lenis lee scroll-padding-top solo — pasarle acá
   * ADEMÁS un offset propio de -88 los restaba dos veces (176px), dejando un margen de más
   * arriba de la sección (la sección anterior asomando) y el título de la sección de
   * destino más abajo de lo esperado. El offset por default tiene que ser 0.
   */
  it('con un Lenis registrado, no pasa offset propio por default (scroll-padding-top del header ya alcanza)', () => {
    const seccion = document.createElement('div');
    seccion.id = 'seccion-test';
    document.body.appendChild(seccion);
    const scrollToMock = vi.fn();

    try {
      service.registrar({ scrollTo: scrollToMock } as never);
      service.scrollToId('seccion-test');
      expect(scrollToMock).toHaveBeenCalledWith(
        '#seccion-test',
        expect.objectContaining({ offset: 0, duration: 1.05, easing: expect.any(Function) }),
      );
    } finally {
      seccion.remove();
      service.registrar(undefined);
    }
  });

  it('un offset explícito sigue pudiendo pasarse para un caso puntual', () => {
    const seccion = document.createElement('div');
    seccion.id = 'seccion-test';
    document.body.appendChild(seccion);
    const scrollToMock = vi.fn();

    try {
      service.registrar({ scrollTo: scrollToMock } as never);
      service.scrollToId('seccion-test', { offset: -40, duration: 0.5 });
      expect(scrollToMock).toHaveBeenCalledWith(
        '#seccion-test',
        expect.objectContaining({ offset: -40, duration: 0.5, easing: expect.any(Function) }),
      );
    } finally {
      seccion.remove();
      service.registrar(undefined);
    }
  });
});
