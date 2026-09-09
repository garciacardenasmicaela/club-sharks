import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Transaction } from '../../../core/models/transaction.model';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { UserService } from '../../../core/services/user.service';
import { SociosComponent } from './socios.component';

function movimiento(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-' + Math.random(),
    uid: 'socio-1',
    tipo: 'compra',
    monto: 1000,
    puntos: 100,
    descripcion: 'Compra',
    operadorUid: 'admin-1',
    fecha: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function socio(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'socio-1',
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'ana@test.com',
    role: 'socio',
    tier: 'cobre',
    puntosDisponibles: 100,
    puntosVigentes: 100,
    puntosHistoricos: 100,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2026-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('SociosComponent', () => {
  let fixture: ComponentFixture<SociosComponent>;
  let component: SociosComponent;
  let listarMock: ReturnType<typeof vi.fn>;
  let buscarMock: ReturnType<typeof vi.fn>;
  let alternarActivoMock: ReturnType<typeof vi.fn>;
  let eliminarUsuarioMock: ReturnType<typeof vi.fn>;
  let recalcularVigenciaMock: ReturnType<typeof vi.fn>;
  let ajustarMock: ReturnType<typeof vi.fn>;
  let historialMock: ReturnType<typeof vi.fn>;
  let alternarRolAdminMock: ReturnType<typeof vi.fn>;
  let promptSpy: ReturnType<typeof vi.spyOn>;
  let alerts: AlertService;
  let esSuperAdmin: boolean;
  const operador = socio({ uid: 'admin-1', role: 'admin' });

  function crearComponente(): void {
    fixture = TestBed.createComponent(SociosComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    listarMock = vi.fn().mockResolvedValue([]);
    buscarMock = vi.fn().mockResolvedValue([]);
    alternarActivoMock = vi.fn().mockResolvedValue(undefined);
    eliminarUsuarioMock = vi.fn().mockResolvedValue(undefined);
    recalcularVigenciaMock = vi.fn().mockResolvedValue('silver');
    ajustarMock = vi.fn().mockResolvedValue(undefined);
    historialMock = vi.fn().mockResolvedValue([]);
    alternarRolAdminMock = vi.fn().mockResolvedValue(undefined);
    promptSpy = vi.spyOn(window, 'prompt');
    esSuperAdmin = false;

    TestBed.configureTestingModule({
      providers: [
        {
          provide: UserService,
          useValue: {
            listar: listarMock,
            buscar: buscarMock,
            alternarActivo: alternarActivoMock,
            eliminar: eliminarUsuarioMock,
            alternarRolAdmin: alternarRolAdminMock,
          },
        },
        {
          provide: PointsService,
          useValue: { recalcularVigencia: recalcularVigenciaMock, ajustar: ajustarMock, historial: historialMock },
        },
        { provide: AuthService, useValue: { appUser: () => operador, esSuperAdmin: () => esSuperAdmin } },
      ],
    });
  });

  it('se crea correctamente y carga los socios al iniciar', async () => {
    listarMock.mockResolvedValue([socio()]);
    crearComponente();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(listarMock).toHaveBeenCalledWith({ max: 5000 });
    expect(component.cargando()).toBe(false);
    expect(component.socios()).toEqual([socio()]);
  });

  it('muestra el teléfono al lado del correo, en la fila de la tabla', async () => {
    listarMock.mockResolvedValue([socio({ email: 'ana@test.com', telefono: '3815551234' })]);
    crearComponente();
    await fixture.whenStable();
    fixture.detectChanges();

    const fila = fixture.nativeElement.textContent;
    expect(fila).toContain('ana@test.com');
    expect(fila).toContain('3815551234');
  });

  it('si falla la carga inicial, muestra el error', async () => {
    listarMock.mockRejectedValue({ code: 'unavailable' });
    crearComponente();
    await fixture.whenStable();

    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
  });

  it('nombreTier devuelve el nombre legible del nivel', () => {
    crearComponente();
    expect(component.nombreTier('gold')).toBe('Gold');
  });

  describe('filtrados', () => {
    const ana = socio({ uid: '1', nombre: 'Ana', apellido: 'García', dni: '30111222', email: 'ana@test.com', tier: 'cobre' });
    const beto = socio({ uid: '2', nombre: 'Beto', apellido: 'López', dni: '28999888', email: 'beto@test.com', tier: 'gold' });

    beforeEach(async () => {
      listarMock.mockResolvedValue([ana, beto]);
      crearComponente();
      await fixture.whenStable();
    });

    it('sin filtro, devuelve todos los socios', () => {
      expect(component.filtrados()).toEqual([ana, beto]);
    });

    it('filtra por nivel', () => {
      component.tierFiltro.set('gold');
      expect(component.filtrados()).toEqual([beto]);
    });

    it('filtra por nombre, sin importar mayúsculas', () => {
      component.filtro.set('BETO');
      expect(component.filtrados()).toEqual([beto]);
    });

    it('filtra por dni', () => {
      component.filtro.set('28999888');
      expect(component.filtrados()).toEqual([beto]);
    });

    it('filtra por email', () => {
      component.filtro.set('ana@test.com');
      expect(component.filtrados()).toEqual([ana]);
    });

    it('combinando texto y nivel sin coincidencias, no devuelve nada', () => {
      component.filtro.set('ana');
      component.tierFiltro.set('gold');
      expect(component.filtrados()).toEqual([]);
    });
  });

  // Bug que estos tests evitan reintroducir: `listar()` solo trae los MAX_SOCIOS más
  // recientes — un socio de antes de esa tanda no está en `socios()` y el filtro de arriba
  // (que solo mira la lista ya cargada) nunca lo va a encontrar, aunque exista de verdad.
  describe('búsqueda exacta en el servidor (socio que quedó afuera de la carga inicial)', () => {
    it('un DNI completo sin coincidencia local busca en el servidor y lo agrega a la lista', async () => {
      listarMock.mockResolvedValue([socio({ uid: '1' })]); // no incluye al que se busca
      const encontrado = socio({ uid: 'viejo', dni: '20123456', nombre: 'Viejo' });
      buscarMock.mockResolvedValue([encontrado]);
      crearComponente();
      await fixture.whenStable();

      component.filtro.set('20123456');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(buscarMock).toHaveBeenCalledWith('20123456');
      expect(component.socios()).toContainEqual(encontrado);
      expect(component.filtrados()).toEqual([encontrado]);
    });

    it('un correo completo sin coincidencia local también dispara la búsqueda', async () => {
      listarMock.mockResolvedValue([]);
      const encontrado = socio({ uid: 'viejo-2', email: 'viejo@test.com' });
      buscarMock.mockResolvedValue([encontrado]);
      crearComponente();
      await fixture.whenStable();

      component.filtro.set('viejo@test.com');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(buscarMock).toHaveBeenCalledWith('viejo@test.com');
      expect(component.filtrados()).toEqual([encontrado]);
    });

    it('si tampoco se encuentra en el servidor, la lista sigue vacía sin romper nada', async () => {
      listarMock.mockResolvedValue([]);
      buscarMock.mockResolvedValue([]);
      crearComponente();
      await fixture.whenStable();

      component.filtro.set('99999999');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(buscarMock).toHaveBeenCalledWith('99999999');
      expect(component.filtrados()).toEqual([]);
      expect(component.buscandoExacto()).toBe(false);
    });

    it('con texto parcial (no un DNI/correo completo) no molesta al servidor en cada letra', async () => {
      listarMock.mockResolvedValue([]);
      crearComponente();
      await fixture.whenStable();

      component.filtro.set('2012345'); // 7 dígitos: podría ser un DNI corto a medio escribir
      fixture.detectChanges();
      await fixture.whenStable();
      component.filtro.set('viejo@test'); // todavía no tiene forma de correo completo
      fixture.detectChanges();
      await fixture.whenStable();

      // "2012345" en realidad SÍ tiene 7 dígitos (el mínimo válido de un DNI real), así que
      // ese caso puntual dispara la búsqueda — lo que este test cubre es el correo a medio
      // escribir, que nunca tiene que disparar nada.
      expect(buscarMock).not.toHaveBeenCalledWith('viejo@test');
    });

    it('no repite la misma búsqueda en el servidor dos veces para el mismo texto', async () => {
      listarMock.mockResolvedValue([]);
      buscarMock.mockResolvedValue([]);
      crearComponente();
      await fixture.whenStable();

      component.filtro.set('99999999');
      fixture.detectChanges();
      await fixture.whenStable();
      component.filtro.set('otracosa');
      fixture.detectChanges();
      component.filtro.set('99999999');
      fixture.detectChanges();
      await fixture.whenStable();

      expect(buscarMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('recalcular', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    it('recalcula la vigencia y avisa el nuevo nivel', async () => {
      await component.recalcular(socio());

      expect(recalcularVigenciaMock).toHaveBeenCalledWith('socio-1');
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('Silver');
      expect(component.ocupado()).toBeNull();
    });

    it('mientras hay una operación en curso, ignora un segundo pedido', () => {
      component.recalcular(socio());
      expect(component.ocupado()).toBe('socio-1');

      component.recalcular(socio({ uid: 'otro' }));
      expect(recalcularVigenciaMock).toHaveBeenCalledTimes(1);
    });

    it('si falla, avisa por AlertService', async () => {
      recalcularVigenciaMock.mockRejectedValue({ code: 'unavailable' });
      await component.recalcular(socio());

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.ocupado()).toBeNull();
    });
  });

  describe('ajustar', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    /** ajustar() primero muestra (y espera a que se cierre) una aclaración de que esto
     *  modifica el TOTAL de puntos, no carga una compra — acá simulamos que el operador ya
     *  la leyó y la cerró, para poder probar el resto del flujo. */
    function ajustarConfirmado(s: AppUser = socio()): Promise<void> {
      const promesa = component.ajustar(s);
      alerts.cerrar();
      return promesa;
    }

    it('antes de pedir el monto, aclara que se modifica el total de puntos y no se carga una compra', () => {
      component.ajustar(socio());
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('total de puntos');
      expect(alerts.pedido()?.mensaje).toContain('no a cargar una compra');
    });

    it('si se cancela el prompt de puntos, no llama al servicio', async () => {
      promptSpy.mockReturnValueOnce(null);
      await ajustarConfirmado();
      expect(ajustarMock).not.toHaveBeenCalled();
    });

    it('con un valor no entero o en cero, avisa por AlertService y no llama al servicio', async () => {
      promptSpy.mockReturnValueOnce('0');
      await ajustarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('El ajuste tiene que ser un número entero distinto de cero.');
      expect(ajustarMock).not.toHaveBeenCalled();
    });

    it('sin motivo, avisa por AlertService y no llama al servicio', async () => {
      promptSpy.mockReturnValueOnce('50').mockReturnValueOnce('   ');
      await ajustarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('El ajuste necesita un motivo.');
      expect(ajustarMock).not.toHaveBeenCalled();
    });

    it('con datos válidos, ajusta los puntos a nombre del operador logueado', async () => {
      promptSpy.mockReturnValueOnce('-50').mockReturnValueOnce('Corrección de carga');
      await ajustarConfirmado();

      expect(ajustarMock).toHaveBeenCalledWith('socio-1', -50, 'Corrección de carga', 'admin-1');
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('Ana Test');
    });

    it('si falla, avisa por AlertService', async () => {
      promptSpy.mockReturnValueOnce('50').mockReturnValueOnce('motivo');
      ajustarMock.mockRejectedValue({ code: 'unavailable' });

      await ajustarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    });
  });

  describe('alternarActivo', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    it('desactiva a un socio activo', async () => {
      await component.alternarActivo(socio({ activo: true }));
      expect(alternarActivoMock).toHaveBeenCalledWith('socio-1', false);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('desactivado');
    });

    it('reactiva a un socio inactivo', async () => {
      await component.alternarActivo(socio({ activo: false }));
      expect(alternarActivoMock).toHaveBeenCalledWith('socio-1', true);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('reactivado');
    });
  });

  describe('puedeAsignarRolAdmin', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    it('false si el que mira no es el admin de admins', () => {
      esSuperAdmin = false;
      expect(component.puedeAsignarRolAdmin(socio())).toBe(false);
    });

    it('true para un socio común, siendo el admin de admins', () => {
      esSuperAdmin = true;
      expect(component.puedeAsignarRolAdmin(socio())).toBe(true);
    });

    it('false sobre la propia cuenta del admin de admins', () => {
      esSuperAdmin = true;
      expect(component.puedeAsignarRolAdmin(socio({ uid: 'admin-1' }))).toBe(false);
    });

    it('false sobre otro admin de admins', () => {
      esSuperAdmin = true;
      expect(component.puedeAsignarRolAdmin(socio({ uid: 'otro-super', superAdmin: true }))).toBe(false);
    });
  });

  describe('alternarRolAdmin', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    function confirmado(s: AppUser): Promise<void> {
      const promesa = component.alternarRolAdmin(s);
      alerts.confirmarSi();
      return promesa;
    }

    it('antes de asignar, pide confirmación con AlertService', () => {
      component.alternarRolAdmin(socio());
      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('Ana Test');
    });

    it('si no se confirma, no llama al servicio', async () => {
      const promesa = component.alternarRolAdmin(socio());
      alerts.cerrar();
      await promesa;
      expect(alternarRolAdminMock).not.toHaveBeenCalled();
    });

    it('confirmando, hace admin a un socio común', async () => {
      await confirmado(socio({ role: 'socio' }));
      expect(alternarRolAdminMock).toHaveBeenCalledWith('socio-1', true);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('ahora es admin');
    });

    it('confirmando, le saca el rol a un admin', async () => {
      await confirmado(socio({ role: 'admin' }));
      expect(alternarRolAdminMock).toHaveBeenCalledWith('socio-1', false);
      expect(alerts.pedido()?.mensaje).toContain('ya no es admin');
    });

    it('si falla, avisa por AlertService', async () => {
      alternarRolAdminMock.mockRejectedValue({ code: 'permission-denied' });
      await confirmado(socio());
      expect(alerts.pedido()?.tipo).toBe('error');
    });
  });

  describe('eliminar', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    /** eliminar() ahora pide confirmación con AlertService.confirmar() (ya no
     *  window.confirm()) — acá simulamos que el operador apretó "Borrar para siempre". */
    function eliminarConfirmado(s: AppUser = socio()): Promise<void> {
      const promesa = component.eliminar(s);
      alerts.confirmarSi();
      return promesa;
    }

    it('no deja borrar la propia cuenta del operador logueado', async () => {
      await component.eliminar(socio({ uid: 'admin-1' }));

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No podés borrar tu propia cuenta desde acá.');
      expect(eliminarUsuarioMock).not.toHaveBeenCalled();
    });

    it('antes de borrar, pide confirmación con AlertService', () => {
      component.eliminar(socio());
      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('Ana Test');
    });

    it('si no se confirma, no borra nada', async () => {
      const promesa = component.eliminar(socio());
      alerts.cerrar();
      await promesa;
      expect(eliminarUsuarioMock).not.toHaveBeenCalled();
    });

    it('confirmando, borra al socio y lo saca de la lista local', async () => {
      await eliminarConfirmado();

      expect(eliminarUsuarioMock).toHaveBeenCalledWith('socio-1');
      expect(component.socios()).toEqual([]);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('Ana Test');
    });

    it('si falla, avisa por AlertService y no toca la lista', async () => {
      eliminarUsuarioMock.mockRejectedValue({ code: 'unavailable' });
      await eliminarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.socios()).toEqual([socio()]);
    });

    it('mientras hay una operación en curso, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el borrado real todavía en vuelo, después de confirmado.
      eliminarUsuarioMock.mockReturnValue(new Promise(() => {}));
      const promesa = component.eliminar(socio());
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.ocupado()).toBe('socio-1');

      component.eliminar(socio({ uid: 'otro' }));
      expect(eliminarUsuarioMock).toHaveBeenCalledTimes(1);
      void promesa;
    });
  });

  describe('alternarExpandido', () => {
    beforeEach(async () => {
      listarMock.mockResolvedValue([socio()]);
      crearComponente();
      await fixture.whenStable();
    });

    it('al desplegar por primera vez, pide el historial y se queda con las últimas 3 compras (no otros tipos)', async () => {
      historialMock.mockResolvedValue([
        movimiento({ id: 'tx-1', tipo: 'compra', fecha: '2026-06-10T00:00:00.000Z' }),
        movimiento({ id: 'tx-2', tipo: 'canje', fecha: '2026-06-09T00:00:00.000Z' }),
        movimiento({ id: 'tx-3', tipo: 'compra', fecha: '2026-06-08T00:00:00.000Z' }),
        movimiento({ id: 'tx-4', tipo: 'compra', fecha: '2026-06-07T00:00:00.000Z' }),
        movimiento({ id: 'tx-5', tipo: 'compra', fecha: '2026-06-06T00:00:00.000Z' }), // 4ta compra: no entra
      ]);

      await component.alternarExpandido(socio());

      expect(historialMock).toHaveBeenCalledWith('socio-1', 30);
      expect(component.expandidos().has('socio-1')).toBe(true);
      expect(component.comprasPorSocio()['socio-1'].map((c) => c.id)).toEqual(['tx-1', 'tx-3', 'tx-4']);
    });

    it('plegar y volver a desplegar no vuelve a pedir el historial (usa la caché)', async () => {
      historialMock.mockResolvedValue([movimiento({ id: 'tx-1' })]);

      await component.alternarExpandido(socio()); // despliega, pide
      await component.alternarExpandido(socio()); // pliega
      expect(component.expandidos().has('socio-1')).toBe(false);

      await component.alternarExpandido(socio()); // despliega de nuevo

      expect(historialMock).toHaveBeenCalledTimes(1);
      expect(component.expandidos().has('socio-1')).toBe(true);
    });

    it('sin compras, la caché queda en una lista vacía (no en falso/undefined)', async () => {
      historialMock.mockResolvedValue([movimiento({ tipo: 'ajuste' }), movimiento({ tipo: 'cumpleanos' })]);

      await component.alternarExpandido(socio());

      expect(component.comprasPorSocio()['socio-1']).toEqual([]);
    });

    it('si falla el pedido, avisa por AlertService y no deja "cargando" trabado', async () => {
      historialMock.mockRejectedValue({ code: 'unavailable' });

      await component.alternarExpandido(socio());

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.cargandoCompras().has('socio-1')).toBe(false);
      expect(component.expandidos().has('socio-1')).toBe(true); // la fila queda abierta, mostrando el error
    });
  });
});
