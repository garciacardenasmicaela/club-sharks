import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { UserService } from '../../../core/services/user.service';
import { SociosComponent } from './socios.component';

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
  let actualizarMock: ReturnType<typeof vi.fn>;
  let eliminarUsuarioMock: ReturnType<typeof vi.fn>;
  let recalcularVigenciaMock: ReturnType<typeof vi.fn>;
  let ajustarMock: ReturnType<typeof vi.fn>;
  let promptSpy: ReturnType<typeof vi.spyOn>;
  let alerts: AlertService;
  const operador = socio({ uid: 'admin-1', role: 'admin' });

  function crearComponente(): void {
    fixture = TestBed.createComponent(SociosComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    listarMock = vi.fn().mockResolvedValue([]);
    actualizarMock = vi.fn().mockResolvedValue(undefined);
    eliminarUsuarioMock = vi.fn().mockResolvedValue(undefined);
    recalcularVigenciaMock = vi.fn().mockResolvedValue('silver');
    ajustarMock = vi.fn().mockResolvedValue(undefined);
    promptSpy = vi.spyOn(window, 'prompt');

    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { listar: listarMock, actualizar: actualizarMock, eliminar: eliminarUsuarioMock } },
        { provide: PointsService, useValue: { recalcularVigencia: recalcularVigenciaMock, ajustar: ajustarMock } },
        { provide: AuthService, useValue: { appUser: () => operador } },
      ],
    });
  });

  it('se crea correctamente y carga los socios al iniciar', async () => {
    listarMock.mockResolvedValue([socio()]);
    crearComponente();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(listarMock).toHaveBeenCalledWith({ max: 1000 });
    expect(component.cargando()).toBe(false);
    expect(component.socios()).toEqual([socio()]);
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
      expect(actualizarMock).toHaveBeenCalledWith('socio-1', { activo: false });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('desactivado');
    });

    it('reactiva a un socio inactivo', async () => {
      await component.alternarActivo(socio({ activo: false }));
      expect(actualizarMock).toHaveBeenCalledWith('socio-1', { activo: true });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('reactivado');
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
});
