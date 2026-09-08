import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Comercio } from '../../../core/models/comercio.model';
import { ComercioService } from '../../../core/services/comercio.service';
import { ComerciosComponent } from './comercios.component';

function comercio(overrides: Partial<Comercio> = {}): Comercio {
  return {
    id: 'c1',
    nombre: 'Gimnasio Sharks',
    categoria: 'gimnasio',
    descripcion: 'Gimnasio aliado',
    beneficio: '15% OFF',
    direccion: 'Av. Siempre Viva 123',
    contacto: '381-1234567',
    activo: true,
    fotoUrl: null,
    ...overrides,
  };
}

describe('ComerciosComponent', () => {
  let fixture: ComponentFixture<ComerciosComponent>;
  let component: ComerciosComponent;
  let listarMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(ComerciosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    listarMock = vi.fn().mockResolvedValue([]);
    TestBed.configureTestingModule({
      imports: [ComerciosComponent],
      providers: [{ provide: ComercioService, useValue: { listar: listarMock } }],
    });
  });

  it('se crea correctamente y pide el catálogo de comercios activos al construirse', () => {
    crear();
    expect(listarMock).toHaveBeenCalledWith(true);
  });

  it('arranca cargando', () => {
    crear();
    expect(component.cargando()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Cargando comercios');
  });

  it('sin comercios, muestra el estado vacío', async () => {
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.cargando()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Los comercios aliados van a aparecer acá.');
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    listarMock.mockRejectedValue({ code: 'unavailable' });
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    expect(fixture.nativeElement.querySelector('.alert.error')).toBeTruthy();
  });

  describe('con comercios cargados', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([
        comercio({ id: 'g1', categoria: 'gimnasio', nombre: 'Gimnasio Uno' }),
        comercio({ id: 'n1', categoria: 'nutricion', nombre: 'Nutrición Dos' }),
        comercio({ id: 'g2', categoria: 'gimnasio', nombre: 'Gimnasio Tres' }),
      ]);
      crear();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('solo arma filtros para las categorías que tienen comercios', () => {
      const ids = component.categoriasConComercios().map((c) => c.id);
      expect(ids).toEqual(['gimnasio', 'nutricion']);
    });

    it('sin filtro elegido, muestra todos los comercios', () => {
      expect(component.filtrados().map((c) => c.id)).toEqual(['g1', 'n1', 'g2']);
    });

    it('al elegir una categoría, filtra la grilla', () => {
      component.categoriaElegida.set('gimnasio');
      fixture.detectChanges();
      expect(component.filtrados().map((c) => c.id)).toEqual(['g1', 'g2']);
    });

    it('el chip "Todos" vuelve a mostrar todo', () => {
      component.categoriaElegida.set('gimnasio');
      fixture.detectChanges();
      const chipTodos: HTMLButtonElement = fixture.nativeElement.querySelector('.filter-chip');
      chipTodos.click();
      fixture.detectChanges();
      expect(component.categoriaElegida()).toBeNull();
      expect(component.filtrados().length).toBe(3);
    });

    it('nombreCategoria() traduce el id a su nombre legible', () => {
      expect(component.nombreCategoria(comercio({ categoria: 'nutricion' }))).toBe('Centro de nutrición');
    });
  });

  it('muestra la foto del comercio debajo del título cuando tiene una cargada', async () => {
    listarMock.mockResolvedValue([comercio({ fotoUrl: 'https://ejemplo.com/logo.jpg' })]);
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.reward-photo');
    expect(img.src).toBe('https://ejemplo.com/logo.jpg');
  });

  it('sin foto cargada, no muestra ningún <img>', async () => {
    listarMock.mockResolvedValue([comercio({ fotoUrl: null })]);
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.reward-photo')).toBeNull();
  });
});
