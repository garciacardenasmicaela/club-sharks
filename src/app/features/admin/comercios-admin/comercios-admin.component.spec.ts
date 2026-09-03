import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Comercio } from '../../../core/models/comercio.model';
import { AlertService } from '../../../core/services/alert.service';
import { ComercioService } from '../../../core/services/comercio.service';
import { ComerciosAdminComponent } from './comercios-admin.component';

function comercio(overrides: Partial<Comercio> = {}): Comercio {
  return {
    id: 'com-1',
    nombre: 'Gimnasio Sharks Fit',
    categoria: 'gimnasio',
    descripcion: 'Sede centro',
    beneficio: '15% OFF',
    direccion: 'Calle Falsa 123',
    contacto: '@sharksfit',
    activo: true,
    ...overrides,
  };
}

describe('ComerciosAdminComponent', () => {
  let fixture: ComponentFixture<ComerciosAdminComponent>;
  let component: ComerciosAdminComponent;
  let listarMock: ReturnType<typeof vi.fn>;
  let crearMock: ReturnType<typeof vi.fn>;
  let actualizarMock: ReturnType<typeof vi.fn>;
  let eliminarMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  function crearComponente(): void {
    fixture = TestBed.createComponent(ComerciosAdminComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    listarMock = vi.fn().mockResolvedValue([]);
    crearMock = vi.fn().mockResolvedValue('nuevo-id');
    actualizarMock = vi.fn().mockResolvedValue(undefined);
    eliminarMock = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ComercioService,
          useValue: { listar: listarMock, crear: crearMock, actualizar: actualizarMock, eliminar: eliminarMock },
        },
      ],
    });
  });

  it('se crea correctamente y carga el catálogo al iniciar', async () => {
    listarMock.mockResolvedValue([comercio()]);
    crearComponente();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(listarMock).toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
    expect(component.comercios()).toEqual([comercio()]);
  });

  it('si falla la carga inicial, muestra el error', async () => {
    listarMock.mockRejectedValue({ code: 'unavailable' });
    crearComponente();
    await fixture.whenStable();

    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    expect(component.cargando()).toBe(false);
  });

  describe('nombreCategoria', () => {
    it('devuelve el nombre legible de una categoría conocida', () => {
      crearComponente();
      expect(component.nombreCategoria('gastronomia')).toBe('Gastronomía saludable');
    });

    it('devuelve el id tal cual si la categoría no está en el listado', () => {
      crearComponente();
      expect(component.nombreCategoria('inexistente' as Comercio['categoria'])).toBe('inexistente');
    });
  });

  describe('invalido', () => {
    it('false mientras el campo no fue tocado, aunque esté vacío', () => {
      crearComponente();
      expect(component.invalido('nombre')).toBe(false);
    });

    it('true una vez tocado si sigue vacío', () => {
      crearComponente();
      component.form.controls.nombre.markAsTouched();
      expect(component.invalido('nombre')).toBe(true);
    });
  });

  describe('guardar', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('con el formulario inválido, marca todo como touched y no llama al servicio', async () => {
      await component.guardar();

      expect(crearMock).not.toHaveBeenCalled();
      expect(component.form.controls.nombre.touched).toBe(true);
    });

    it('con datos válidos, crea el comercio siempre visible', async () => {
      component.form.setValue({
        nombre: 'Nutrición Sur',
        categoria: 'nutricion',
        descripcion: 'desc',
        beneficio: '10% OFF',
        direccion: 'dir',
        contacto: 'contacto',
      });

      await component.guardar();

      expect(crearMock).toHaveBeenCalledWith({
        nombre: 'Nutrición Sur',
        categoria: 'nutricion',
        descripcion: 'desc',
        beneficio: '10% OFF',
        direccion: 'dir',
        contacto: 'contacto',
        activo: true,
      });
      // vuelve a modo alta y recarga el catálogo
      expect(component.editandoId()).toBeNull();
      expect(listarMock).toHaveBeenCalledTimes(2);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('"Nutrición Sur" fue agregado.');
    });

    it('editando un comercio existente, llama a actualizar con su id', async () => {
      component.editar(comercio({ id: 'com-9' }));
      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('com-9', expect.objectContaining({ nombre: comercio().nombre }));
      expect(crearMock).not.toHaveBeenCalled();
      expect(alerts.pedido()?.mensaje).toBe(`"${comercio().nombre}" fue actualizado.`);
    });

    it('editando un comercio que estaba oculto, lo vuelve a mostrar igual', async () => {
      component.editar(comercio({ id: 'com-oculto', activo: false }));
      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('com-oculto', expect.objectContaining({ activo: true }));
    });

    it('si el servicio rechaza, avisa por AlertService y deja de guardar', async () => {
      component.form.setValue({
        nombre: 'X',
        categoria: 'otro',
        descripcion: '',
        beneficio: 'Y',
        direccion: '',
        contacto: '',
      });
      crearMock.mockRejectedValue({ code: 'permission-denied' });

      await component.guardar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No tenés permisos para hacer esta operación.');
      expect(component.guardando()).toBe(false);
    });
  });

  describe('editar / cancelar', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('editar() carga los datos del comercio en el formulario', () => {
      const c = comercio({ id: 'com-5', nombre: 'Otro nombre' });
      component.editar(c);

      expect(component.editandoId()).toBe('com-5');
      expect(component.form.getRawValue()).toEqual({
        nombre: 'Otro nombre',
        categoria: 'gimnasio',
        descripcion: 'Sede centro',
        beneficio: '15% OFF',
        direccion: 'Calle Falsa 123',
        contacto: '@sharksfit',
      });
    });

    it('cancelar() sale de edición y limpia el formulario', () => {
      component.editar(comercio());
      component.cancelar();

      expect(component.editandoId()).toBeNull();
      expect(component.form.controls.nombre.value).toBe('');
      expect(component.form.controls.categoria.value).toBe('gimnasio');
    });
  });

  describe('eliminar', () => {
    beforeEach(() => {
      crearComponente();
    });

    /** eliminar() pide confirmación con AlertService.confirmar() (ya no window.confirm())
     *  antes de borrar — acá simulamos que se confirmó. */
    function eliminarConfirmado(c: Comercio): Promise<void> {
      const promesa = component.eliminar(c);
      alerts.confirmarSi();
      return promesa;
    }

    it('antes de borrar, pide confirmación con AlertService', () => {
      component.eliminar(comercio());
      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain(comercio().nombre);
    });

    it('si no se confirma, no borra nada', async () => {
      const promesa = component.eliminar(comercio());
      alerts.cerrar();
      await promesa;
      expect(eliminarMock).not.toHaveBeenCalled();
    });

    it('confirmando, borra el comercio y recarga el catálogo', async () => {
      await eliminarConfirmado(comercio({ id: 'com-7' }));

      expect(eliminarMock).toHaveBeenCalledWith('com-7');
      expect(listarMock).toHaveBeenCalledTimes(2);
      expect(component.eliminandoId()).toBeNull();
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe(`"${comercio().nombre}" fue borrado del catálogo.`);
    });

    it('mientras hay un borrado en curso, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el borrado real todavía en vuelo, después de confirmado.
      eliminarMock.mockReturnValue(new Promise(() => {}));
      const promesa = component.eliminar(comercio({ id: 'com-1' }));
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.eliminandoId()).toBe('com-1');

      component.eliminar(comercio({ id: 'com-2' }));
      expect(eliminarMock).toHaveBeenCalledTimes(1);
      expect(eliminarMock).toHaveBeenCalledWith('com-1');
      void promesa;
    });

    it('si el borrado falla, avisa por AlertService', async () => {
      eliminarMock.mockRejectedValue({ code: 'unavailable' });
      await eliminarConfirmado(comercio());

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.eliminandoId()).toBeNull();
    });
  });
});
