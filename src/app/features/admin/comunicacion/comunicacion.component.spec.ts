import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Campaign } from '../../../core/models/notification.model';
import { ClubSettings } from '../../../core/models/settings.model';
import { AlertService } from '../../../core/services/alert.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SettingsService } from '../../../core/services/settings.service';
import { ComunicacionComponent } from './comunicacion.component';

function settingsBase(overrides: Partial<ClubSettings> = {}): ClubSettings {
  return {
    lema: 'Bienvenido al club',
    puntosCumpleanos: 1000,
    actualizadoEn: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function campanaBase(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'campana-1',
    asunto: 'Promo de verano',
    cuerpo: 'Traé este correo para el descuento.',
    tiersDestino: [],
    estado: 'enviada',
    destinatarios: 40,
    creadaEn: '2026-01-01T00:00:00.000Z',
    enviadaEn: '2026-01-01T00:05:00.000Z',
    ...overrides,
  };
}

describe('ComunicacionComponent', () => {
  let fixture: ComponentFixture<ComunicacionComponent>;
  let component: ComunicacionComponent;
  let cargarMock: ReturnType<typeof vi.fn>;
  let guardarMock: ReturnType<typeof vi.fn>;
  let listarCampanasMock: ReturnType<typeof vi.fn>;
  let eliminarCampanasMock: ReturnType<typeof vi.fn>;
  let enviarMock: ReturnType<typeof vi.fn>;
  let guardarBorradorMock: ReturnType<typeof vi.fn>;
  let correrCumpleanosMock: ReturnType<typeof vi.fn>;
  let nuevoIdCampanaMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  function crearComponente(): void {
    fixture = TestBed.createComponent(ComunicacionComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    cargarMock = vi.fn().mockResolvedValue(settingsBase());
    guardarMock = vi.fn().mockResolvedValue(undefined);
    listarCampanasMock = vi.fn().mockResolvedValue([]);
    eliminarCampanasMock = vi.fn().mockResolvedValue(undefined);
    enviarMock = vi.fn();
    guardarBorradorMock = vi.fn();
    correrCumpleanosMock = vi.fn();
    let contadorId = 0;
    nuevoIdCampanaMock = vi.fn(() => `id-generado-${++contadorId}`);

    TestBed.configureTestingModule({
      providers: [
        { provide: SettingsService, useValue: { cargar: cargarMock, guardar: guardarMock } },
        {
          provide: NotificationService,
          useValue: {
            listarCampanas: listarCampanasMock,
            eliminarCampanas: eliminarCampanasMock,
            enviar: enviarMock,
            guardarBorrador: guardarBorradorMock,
            correrCumpleanos: correrCumpleanosMock,
            nuevoIdCampana: nuevoIdCampanaMock,
          },
        },
      ],
    });
  });

  it('se crea correctamente y carga el lema, los puntos de cumpleaños y las campañas', async () => {
    cargarMock.mockResolvedValue(settingsBase({ lema: 'Hola socios', puntosCumpleanos: 500 }));
    listarCampanasMock.mockResolvedValue([campanaBase()]);
    crearComponente();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(component.cargando()).toBe(false);
    expect(component.lemaForm.value.lema).toBe('Hola socios');
    expect(component.cumpleanosForm.value.puntosCumpleanos).toBe(500);
    expect(component.campanas()).toEqual([campanaBase()]);
  });

  it('si falla la carga inicial, muestra el error', async () => {
    cargarMock.mockRejectedValue({ code: 'unavailable' });
    crearComponente();
    await fixture.whenStable();

    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    expect(component.cargando()).toBe(false);
  });

  describe('invalido', () => {
    it('false mientras el campo no fue tocado, aunque esté vacío', () => {
      crearComponente();
      expect(component.invalido(component.campanaForm, 'asunto')).toBe(false);
    });

    it('true una vez tocado si sigue inválido', () => {
      crearComponente();
      component.campanaForm.controls.asunto.markAsTouched();
      expect(component.invalido(component.campanaForm, 'asunto')).toBe(true);
    });
  });

  describe('destinos y selección de campañas', () => {
    beforeEach(async () => {
      listarCampanasMock.mockResolvedValue([campanaBase({ id: 'c1' }), campanaBase({ id: 'c2' })]);
      crearComponente();
      await fixture.whenStable();
    });

    it('alternarDestino agrega y saca un nivel de la lista de destinos', () => {
      component.alternarDestino('gold');
      expect(component.destinos()).toEqual(['gold']);
      component.alternarDestino('gold');
      expect(component.destinos()).toEqual([]);
    });

    it('todasSeleccionadas es false hasta que se marcan todas las campañas', () => {
      expect(component.todasSeleccionadas()).toBe(false);
      component.alternarSeleccion('c1');
      expect(component.todasSeleccionadas()).toBe(false);
      component.alternarSeleccion('c2');
      expect(component.todasSeleccionadas()).toBe(true);
    });

    it('alternarSeleccion agrega y saca un id del set de seleccionadas', () => {
      component.alternarSeleccion('c1');
      expect(component.seleccionadas().has('c1')).toBe(true);
      component.alternarSeleccion('c1');
      expect(component.seleccionadas().has('c1')).toBe(false);
    });

    it('alternarTodas con checked=true selecciona todas, con false las limpia', () => {
      component.alternarTodas({ target: { checked: true } } as unknown as Event);
      expect(component.seleccionadas()).toEqual(new Set(['c1', 'c2']));

      component.alternarTodas({ target: { checked: false } } as unknown as Event);
      expect(component.seleccionadas()).toEqual(new Set());
    });
  });

  describe('borrarSeleccionadas', () => {
    beforeEach(async () => {
      listarCampanasMock.mockResolvedValue([campanaBase({ id: 'c1' }), campanaBase({ id: 'c2' })]);
      crearComponente();
      await fixture.whenStable();
      component.alternarSeleccion('c1');
    });

    /** borrarSeleccionadas() pide confirmación con AlertService.confirmar() (ya no
     *  window.confirm()) antes de borrar — acá simulamos que se confirmó. */
    function borrarConfirmado(): Promise<void> {
      const promesa = component.borrarSeleccionadas();
      alerts.confirmarSi();
      return promesa;
    }

    it('sin nada seleccionado, no hace nada', async () => {
      component.seleccionadas.set(new Set());
      await component.borrarSeleccionadas();
      expect(alerts.pedido()).toBeNull();
      expect(eliminarCampanasMock).not.toHaveBeenCalled();
    });

    it('si no se confirma, no borra nada', async () => {
      const promesa = component.borrarSeleccionadas();
      alerts.cerrar();
      await promesa;
      expect(eliminarCampanasMock).not.toHaveBeenCalled();
    });

    it('confirmando, borra las campañas seleccionadas y las saca de la lista', async () => {
      await borrarConfirmado();

      expect(eliminarCampanasMock).toHaveBeenCalledWith(['c1']);
      expect(component.campanas().map((c) => c.id)).toEqual(['c2']);
      expect(component.seleccionadas()).toEqual(new Set());
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('1 campaña borrada.');
    });

    it('con más de una campaña, pluraliza el aviso', async () => {
      component.alternarSeleccion('c2');
      await borrarConfirmado();
      expect(alerts.pedido()?.mensaje).toBe('2 campañas borradas.');
    });

    it('si falla, avisa por AlertService', async () => {
      eliminarCampanasMock.mockRejectedValue({ code: 'unavailable' });
      await borrarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.borrandoCampanas()).toBe(false);
    });

    it('mientras hay un borrado en curso, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el borrado real todavía en vuelo, después de confirmado.
      eliminarCampanasMock.mockReturnValue(new Promise(() => {}));
      const promesa = component.borrarSeleccionadas();
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.borrandoCampanas()).toBe(true);

      component.borrarSeleccionadas();
      expect(eliminarCampanasMock).toHaveBeenCalledTimes(1);
      void promesa;
    });
  });

  describe('guardarLema', () => {
    beforeEach(() => crearComponente());

    it('guarda el lema tal cual está en el formulario', async () => {
      component.lemaForm.setValue({ lema: 'Nuevo lema del club' });
      await component.guardarLema();

      expect(guardarMock).toHaveBeenCalledWith({ lema: 'Nuevo lema del club' });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Lema guardado.');
      expect(component.lemaForm.value.lema).toBe('Nuevo lema del club');
    });

    it('si falla, avisa por AlertService', async () => {
      guardarMock.mockRejectedValue({ code: 'permission-denied' });
      await component.guardarLema();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No tenés permisos para hacer esta operación.');
      expect(component.guardandoLema()).toBe(false);
    });

    it('mientras se está guardando, ignora un segundo pedido', () => {
      component.guardarLema();
      expect(component.guardandoLema()).toBe(true);

      component.guardarLema();
      expect(guardarMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('guardarPuntosCumpleanos', () => {
    beforeEach(() => crearComponente());

    it('con un valor negativo, el formulario queda inválido y no llama al servicio', async () => {
      component.cumpleanosForm.controls.puntosCumpleanos.setValue(-5);
      await component.guardarPuntosCumpleanos();
      expect(guardarMock).not.toHaveBeenCalled();
    });

    it('con un valor válido, guarda los puntos convertidos a número', async () => {
      component.cumpleanosForm.controls.puntosCumpleanos.setValue(2500);
      await component.guardarPuntosCumpleanos();

      expect(guardarMock).toHaveBeenCalledWith({ puntosCumpleanos: 2500 });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Puntos de cumpleaños guardados.');
      expect(component.cumpleanosForm.value.puntosCumpleanos).toBe(2500);
    });

    it('si falla, avisa por AlertService', async () => {
      guardarMock.mockRejectedValue({ code: 'unavailable' });
      await component.guardarPuntosCumpleanos();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    });

    it('mientras se está guardando, ignora un segundo pedido', () => {
      component.guardarPuntosCumpleanos();
      expect(component.guardandoPuntosCumpleanos()).toBe(true);

      component.guardarPuntosCumpleanos();
      expect(guardarMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('enviarCampana', () => {
    beforeEach(() => crearComponente());

    function completarFormularioValido() {
      component.campanaForm.setValue({ asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje' });
    }

    it('con el formulario incompleto no llama al servicio', async () => {
      await component.enviarCampana();
      expect(enviarMock).not.toHaveBeenCalled();
    });

    it('con datos válidos, envía la campaña con los niveles destino elegidos y un id nuevo', async () => {
      completarFormularioValido();
      component.alternarDestino('gold');
      component.alternarDestino('elite');
      enviarMock.mockResolvedValue({ campanaId: 'id-generado-1', destinatarios: 12 });

      await component.enviarCampana();

      expect(enviarMock).toHaveBeenCalledWith(
        { asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje', tiersDestino: ['gold', 'elite'] },
        'id-generado-1',
      );
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Campaña enviada a 12 socios.');
      expect(component.campanaForm.value.asunto).toBeFalsy();
      expect(component.destinos()).toEqual([]);
      expect(listarCampanasMock).toHaveBeenCalledTimes(2);
    });

    it('si falla el envío, avisa por AlertService y no resetea el formulario', async () => {
      completarFormularioValido();
      enviarMock.mockRejectedValue({ code: 'unavailable' });

      await component.enviarCampana();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.campanaForm.value.asunto).toBe('Asunto');
      expect(component.enviando()).toBe(false);
    });

    // Bug real: sin reusar el id, un reintento después de un error armaba una campaña
    // nueva y volvía a mandarle el correo a TODA la audiencia — incluida la gente que ya
    // lo había recibido en el intento anterior (si ese intento había fallado recién al
    // final, o si solo se perdió la respuesta pero el envío ya había terminado bien del
    // lado del servidor). Reusar el mismo id le permite al servidor darse cuenta.
    it('si falla el envío, un reintento reusa el mismo id de campaña en vez de generar uno nuevo', async () => {
      completarFormularioValido();
      enviarMock.mockRejectedValueOnce({ code: 'unavailable' });
      enviarMock.mockResolvedValueOnce({ campanaId: 'id-generado-1', destinatarios: 12 });

      await component.enviarCampana();
      await component.enviarCampana();

      expect(nuevoIdCampanaMock).toHaveBeenCalledTimes(1);
      expect(enviarMock).toHaveBeenNthCalledWith(
        1,
        { asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje', tiersDestino: [] },
        'id-generado-1',
      );
      expect(enviarMock).toHaveBeenNthCalledWith(
        2,
        { asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje', tiersDestino: [] },
        'id-generado-1',
      );
    });

    it('tras un envío exitoso, el próximo envío genera un id nuevo (no reusa el de la campaña ya mandada)', async () => {
      completarFormularioValido();
      enviarMock.mockResolvedValue({ campanaId: 'id-generado-1', destinatarios: 5 });
      await component.enviarCampana();

      completarFormularioValido();
      await component.enviarCampana();

      expect(nuevoIdCampanaMock).toHaveBeenCalledTimes(2);
      expect(enviarMock).toHaveBeenNthCalledWith(2, expect.anything(), 'id-generado-2');
    });

    it('mientras se está enviando, ignora un segundo pedido', () => {
      completarFormularioValido();
      component.enviarCampana();
      expect(component.enviando()).toBe(true);

      component.enviarCampana();
      expect(enviarMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('guardarBorrador', () => {
    beforeEach(() => crearComponente());

    function completarFormularioValido() {
      component.campanaForm.setValue({ asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje' });
    }

    it('con el formulario incompleto no llama al servicio', async () => {
      await component.guardarBorrador();
      expect(guardarBorradorMock).not.toHaveBeenCalled();
    });

    it('con datos válidos, guarda el borrador con los niveles destino elegidos y recarga la lista', async () => {
      completarFormularioValido();
      component.alternarDestino('silver');
      guardarBorradorMock.mockResolvedValue('borrador-1');

      await component.guardarBorrador();

      expect(guardarBorradorMock).toHaveBeenCalledWith({
        asunto: 'Asunto',
        cuerpo: 'Cuerpo del mensaje',
        tiersDestino: ['silver'],
      });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Borrador guardado.');
      expect(component.campanaForm.value.asunto).toBeFalsy();
      expect(component.destinos()).toEqual([]);
      expect(listarCampanasMock).toHaveBeenCalledTimes(2);
    });

    it('si falla, avisa por AlertService y no resetea el formulario', async () => {
      completarFormularioValido();
      guardarBorradorMock.mockRejectedValue({ code: 'unavailable' });

      await component.guardarBorrador();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.campanaForm.value.asunto).toBe('Asunto');
    });

    it('mientras se está guardando o enviando, ignora un segundo pedido', () => {
      completarFormularioValido();
      component.guardarBorrador();
      expect(component.guardandoBorrador()).toBe(true);

      component.guardarBorrador();
      expect(guardarBorradorMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('correrCumples', () => {
    beforeEach(() => crearComponente());

    it('sin socios que cumplan años, avisa que no hubo nadie', async () => {
      correrCumpleanosMock.mockResolvedValue({
        fecha: '2026-09-01',
        socios: [],
        puntosPorSocio: 1000,
        ejecutadaEn: '2026-09-01T12:00:00.000Z',
      });

      await component.correrCumples();

      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Hoy no cumple años ningún socio.');
    });

    it('con socios que cumplen años, informa cuántos y cuántos puntos recibieron', async () => {
      correrCumpleanosMock.mockResolvedValue({
        fecha: '2026-09-01',
        socios: ['socio-1', 'socio-2', 'socio-3'],
        puntosPorSocio: 1000,
        ejecutadaEn: '2026-09-01T12:00:00.000Z',
      });

      await component.correrCumples();

      expect(alerts.pedido()?.mensaje).toBe('3 socios recibieron 1000 puntos de regalo.');
    });

    it('si falla, avisa por AlertService', async () => {
      correrCumpleanosMock.mockRejectedValue({ code: 'unavailable' });

      await component.correrCumples();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.corriendoCumples()).toBe(false);
    });
  });
});
