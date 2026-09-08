import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Reward } from '../../../core/models/reward.model';
import { AlertService } from '../../../core/services/alert.service';
import { RewardService } from '../../../core/services/reward.service';
import { PremiosAdminComponent } from './premios-admin.component';

function premio(overrides: Partial<Reward> = {}): Reward {
  return {
    id: 'premio-1',
    nombre: 'Gorra de la marca',
    descripcion: 'Gorra negra',
    costoPuntos: 2000,
    stock: 10,
    activo: true,
    fotoUrl: null,
    ...overrides,
  };
}

/** Simula el evento (change) de un <input type="file"> con un único archivo elegido. */
function eventoConArchivo(archivo: File): Event {
  const input = document.createElement('input');
  input.type = 'file';
  Object.defineProperty(input, 'files', { value: [archivo] });
  return { target: input } as unknown as Event;
}

describe('PremiosAdminComponent', () => {
  let fixture: ComponentFixture<PremiosAdminComponent>;
  let component: PremiosAdminComponent;
  let listarMock: ReturnType<typeof vi.fn>;
  let crearMock: ReturnType<typeof vi.fn>;
  let actualizarMock: ReturnType<typeof vi.fn>;
  let eliminarMock: ReturnType<typeof vi.fn>;
  let sembrarSugeridosMock: ReturnType<typeof vi.fn>;
  let subirFotoMock: ReturnType<typeof vi.fn>;
  let borrarFotoMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  function crearComponente(): void {
    fixture = TestBed.createComponent(PremiosAdminComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    // jsdom no implementa los blob URLs de verdad; se mockean para probar la preview sin
    // depender de eso.
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    URL.revokeObjectURL = vi.fn();

    listarMock = vi.fn().mockResolvedValue([]);
    crearMock = vi.fn().mockResolvedValue('nuevo-id');
    actualizarMock = vi.fn().mockResolvedValue(undefined);
    eliminarMock = vi.fn().mockResolvedValue(undefined);
    sembrarSugeridosMock = vi.fn().mockResolvedValue(6);
    subirFotoMock = vi.fn().mockResolvedValue('https://ejemplo.com/foto.jpg');
    borrarFotoMock = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        {
          provide: RewardService,
          useValue: {
            listar: listarMock,
            crear: crearMock,
            actualizar: actualizarMock,
            eliminar: eliminarMock,
            sembrarSugeridos: sembrarSugeridosMock,
            subirFoto: subirFotoMock,
            borrarFoto: borrarFotoMock,
          },
        },
      ],
    });
  });

  it('se crea correctamente y carga el catálogo al iniciar', async () => {
    listarMock.mockResolvedValue([premio()]);
    crearComponente();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(listarMock).toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
    expect(component.premios()).toEqual([premio()]);
  });

  it('si falla la carga inicial, muestra el error', async () => {
    listarMock.mockRejectedValue({ code: 'unavailable' });
    crearComponente();
    await fixture.whenStable();

    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
  });

  describe('invalido', () => {
    it('costoPuntos por debajo de 1 es inválido una vez tocado', () => {
      crearComponente();
      component.form.controls.costoPuntos.setValue(0);
      component.form.controls.costoPuntos.markAsTouched();
      expect(component.invalido('costoPuntos')).toBe(true);
    });

    it('costoPuntos con el valor por default es válido', () => {
      crearComponente();
      component.form.controls.costoPuntos.markAsTouched();
      expect(component.invalido('costoPuntos')).toBe(false);
    });

    // Bug real: el campo de stock no tenía Validators.min(0) del lado de Angular —
    // solo el atributo HTML min="0", que no bloquea si se tipea el número a mano. No
    // rompía nada río abajo (RewardService.listar ya trata cualquier stock <= 0 como
    // "sin stock", y el canje lo vuelve a chequear en el servidor), pero el form dejaba
    // guardar un valor sin sentido sin ningún aviso.
    it('stock negativo es inválido una vez tocado', () => {
      crearComponente();
      component.form.controls.stock.setValue(-1);
      component.form.controls.stock.markAsTouched();
      expect(component.invalido('stock')).toBe(true);
    });

    it('stock vacío (null, "ilimitado") sigue siendo válido', () => {
      crearComponente();
      component.form.controls.stock.setValue(null);
      component.form.controls.stock.markAsTouched();
      expect(component.invalido('stock')).toBe(false);
    });

    it('stock en 0 es válido (un premio agotado, no uno con dato inválido)', () => {
      crearComponente();
      component.form.controls.stock.setValue(0);
      component.form.controls.stock.markAsTouched();
      expect(component.invalido('stock')).toBe(false);
    });
  });

  describe('guardar', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('con el formulario inválido no llama al servicio', async () => {
      component.form.controls.nombre.setValue('');
      await component.guardar();
      expect(crearMock).not.toHaveBeenCalled();
    });

    it('con datos válidos, crea el premio convirtiendo los números y siempre visible', async () => {
      component.form.setValue({
        nombre: 'Remera',
        descripcion: 'desc',
        costoPuntos: 1500,
        stock: 20,
      });

      await component.guardar();

      expect(crearMock).toHaveBeenCalledWith({
        nombre: 'Remera',
        descripcion: 'desc',
        costoPuntos: 1500,
        stock: 20,
        activo: true,
        fotoUrl: null,
      });
      expect(component.editandoId()).toBeNull();
      expect(listarMock).toHaveBeenCalledTimes(2);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('"Remera" fue creado.');
    });

    it('con el stock vacío (null), lo manda como ilimitado', async () => {
      component.form.setValue({
        nombre: 'Remera',
        descripcion: '',
        costoPuntos: 1500,
        stock: null,
      });

      await component.guardar();

      expect(crearMock).toHaveBeenCalledWith(expect.objectContaining({ stock: null }));
    });

    it('con el stock como cadena vacía, también lo trata como ilimitado', async () => {
      component.form.setValue({
        nombre: 'Remera',
        descripcion: '',
        costoPuntos: 1500,
        stock: '' as unknown as number | null,
      });

      await component.guardar();

      expect(crearMock).toHaveBeenCalledWith(expect.objectContaining({ stock: null }));
    });

    it('editando un premio existente, llama a actualizar con su id', async () => {
      component.editar(premio({ id: 'premio-9' }));
      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('premio-9', expect.objectContaining({ nombre: premio().nombre }));
      expect(crearMock).not.toHaveBeenCalled();
      expect(alerts.pedido()?.mensaje).toBe(`"${premio().nombre}" fue actualizado.`);
    });

    it('si el servicio rechaza, avisa por AlertService', async () => {
      component.form.setValue({
        nombre: 'X',
        descripcion: '',
        costoPuntos: 500,
        stock: null,
      });
      crearMock.mockRejectedValue({ code: 'permission-denied' });

      await component.guardar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No tenés permisos para hacer esta operación.');
      expect(component.guardando()).toBe(false);
    });

    it('editando un premio que estaba oculto, lo vuelve a mostrar igual', async () => {
      component.editar(premio({ id: 'premio-oculto', activo: false }));
      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('premio-oculto', expect.objectContaining({ activo: true }));
    });
  });

  describe('editar / cancelar', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('editar() carga los datos del premio, incluido el stock', () => {
      const p = premio({ id: 'premio-5', stock: null });
      component.editar(p);

      expect(component.editandoId()).toBe('premio-5');
      expect(component.form.getRawValue()).toEqual({
        nombre: p.nombre,
        descripcion: p.descripcion,
        costoPuntos: p.costoPuntos,
        stock: null,
      });
    });

    it('cancelar() sale de edición y vuelve a los valores por default', () => {
      component.editar(premio());
      component.cancelar();

      expect(component.editandoId()).toBeNull();
      expect(component.form.controls.nombre.value).toBe('');
      expect(component.form.controls.costoPuntos.value).toBe(1000);
      expect(component.form.controls.stock.value).toBeNull();
    });
  });

  describe('sembrar', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('carga el catálogo sugerido y recarga la lista', async () => {
      await component.sembrar();

      expect(sembrarSugeridosMock).toHaveBeenCalled();
      expect(listarMock).toHaveBeenCalledTimes(2);
      expect(component.sembrando()).toBe(false);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Catálogo de ejemplo cargado.');
    });

    it('mientras está sembrando, ignora un segundo pedido', () => {
      component.sembrar();
      expect(component.sembrando()).toBe(true);

      component.sembrar();
      expect(sembrarSugeridosMock).toHaveBeenCalledTimes(1);
    });

    it('si falla, avisa por AlertService', async () => {
      sembrarSugeridosMock.mockRejectedValue({ code: 'unavailable' });
      await component.sembrar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.sembrando()).toBe(false);
    });
  });

  describe('eliminar', () => {
    beforeEach(() => {
      crearComponente();
    });

    /** eliminar() pide confirmación con AlertService.confirmar() (ya no window.confirm())
     *  antes de borrar — acá simulamos que se confirmó. */
    function eliminarConfirmado(p: Reward): Promise<void> {
      const promesa = component.eliminar(p);
      alerts.confirmarSi();
      return promesa;
    }

    it('antes de borrar, pide confirmación con AlertService', () => {
      component.eliminar(premio());
      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain(premio().nombre);
    });

    it('si no se confirma, no borra nada', async () => {
      const promesa = component.eliminar(premio());
      alerts.cerrar();
      await promesa;
      expect(eliminarMock).not.toHaveBeenCalled();
    });

    it('confirmando, borra el premio y recarga el catálogo', async () => {
      await eliminarConfirmado(premio({ id: 'premio-7' }));

      expect(eliminarMock).toHaveBeenCalledWith('premio-7');
      expect(listarMock).toHaveBeenCalledTimes(2);
      expect(component.eliminandoId()).toBeNull();
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe(`"${premio().nombre}" fue borrado del catálogo.`);
    });

    it('si se borra el premio que se estaba editando, sale del modo edición', async () => {
      const p = premio({ id: 'premio-3' });
      component.editar(p);

      await eliminarConfirmado(p);

      expect(component.editandoId()).toBeNull();
      expect(component.form.controls.nombre.value).toBe('');
    });

    it('mientras hay un borrado en curso, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el borrado real todavía en vuelo, después de confirmado.
      eliminarMock.mockReturnValue(new Promise(() => {}));
      const promesa = component.eliminar(premio({ id: 'premio-1' }));
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.eliminandoId()).toBe('premio-1');

      component.eliminar(premio({ id: 'premio-2' }));
      expect(eliminarMock).toHaveBeenCalledTimes(1);
      void promesa;
    });

    it('si el borrado falla, avisa por AlertService', async () => {
      eliminarMock.mockRejectedValue({ code: 'unavailable' });
      await eliminarConfirmado(premio());

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.eliminandoId()).toBeNull();
    });
  });

  describe('foto', () => {
    beforeEach(() => {
      crearComponente();
    });

    it('editar() muestra la foto ya guardada del premio como preview', () => {
      component.editar(premio({ fotoUrl: 'https://ejemplo.com/actual.jpg' }));
      expect(component.fotoPreviewUrl()).toBe('https://ejemplo.com/actual.jpg');
    });

    it('cancelar() saca la preview', () => {
      component.editar(premio({ fotoUrl: 'https://ejemplo.com/actual.jpg' }));
      component.cancelar();
      expect(component.fotoPreviewUrl()).toBeNull();
    });

    it('elegir un archivo lo previsualiza local, sin subirlo todavía', () => {
      const archivo = new File(['x'], 'medias.jpg', { type: 'image/jpeg' });
      component.onFotoElegida(eventoConArchivo(archivo));

      expect(component.fotoPreviewUrl()).toBe('blob:mock-url');
      expect(subirFotoMock).not.toHaveBeenCalled();
    });

    it('al crear un premio con foto elegida, la sube después de crear el documento', async () => {
      const archivo = new File(['x'], 'medias.jpg', { type: 'image/jpeg' });
      component.form.setValue({ nombre: 'Medias', descripcion: '', costoPuntos: 1000, stock: null });
      component.onFotoElegida(eventoConArchivo(archivo));

      await component.guardar();

      expect(crearMock).toHaveBeenCalledWith(expect.objectContaining({ fotoUrl: null }));
      expect(subirFotoMock).toHaveBeenCalledWith('nuevo-id', archivo);
    });

    it('al editar un premio con una foto nueva elegida, la sube con el id existente', async () => {
      const archivo = new File(['x'], 'medias.jpg', { type: 'image/jpeg' });
      component.editar(premio({ id: 'premio-9' }));
      component.onFotoElegida(eventoConArchivo(archivo));

      await component.guardar();

      expect(subirFotoMock).toHaveBeenCalledWith('premio-9', archivo);
      expect(borrarFotoMock).not.toHaveBeenCalled();
    });

    it('al pedir "Quitar foto" y guardar, la borra en vez de subir nada', async () => {
      component.editar(premio({ id: 'premio-9', fotoUrl: 'https://ejemplo.com/actual.jpg' }));
      component.quitarFoto();

      await component.guardar();

      expect(borrarFotoMock).toHaveBeenCalledWith('premio-9');
      expect(subirFotoMock).not.toHaveBeenCalled();
    });

    it('guardar sin tocar la foto no sube ni borra nada', async () => {
      component.editar(premio({ id: 'premio-9' }));
      await component.guardar();

      expect(subirFotoMock).not.toHaveBeenCalled();
      expect(borrarFotoMock).not.toHaveBeenCalled();
    });
  });
});
