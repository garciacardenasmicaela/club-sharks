import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MovimientoAdmin } from '../../../core/models/movimiento-admin.model';
import { AppUser } from '../../../core/models/user.model';
import { MovimientoAdminService } from '../../../core/services/movimiento-admin.service';
import { UserService } from '../../../core/services/user.service';
import { AdminsComponent } from './admins.component';

function admin(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'admin-1',
    nombre: 'Daniela',
    apellido: 'Gómez',
    dni: '30111222',
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: 'daniela@clubsharks.com.ar',
    role: 'admin',
    tier: 'cobre',
    puntosDisponibles: 0,
    puntosVigentes: 0,
    puntosHistoricos: 0,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2026-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

function movimiento(overrides: Partial<MovimientoAdmin> = {}): MovimientoAdmin {
  return {
    id: 'mov-' + Math.random(),
    adminUid: 'admin-1',
    adminNombre: 'Daniela Gómez',
    tipo: 'compra',
    socioUid: 'socio-1',
    socioNombre: 'Juan Pérez',
    detalle: 'Compra por $10.000',
    monto: 10_000,
    puntos: 1000,
    fecha: '2026-09-05T12:00:00.000Z',
    ...overrides,
  };
}

describe('AdminsComponent', () => {
  let fixture: ComponentFixture<AdminsComponent>;
  let component: AdminsComponent;
  let listarAdminsMock: ReturnType<typeof vi.fn>;
  let listarDesdeMock: ReturnType<typeof vi.fn>;

  function crear(): void {
    fixture = TestBed.createComponent(AdminsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    // Fija "hoy" en septiembre de 2026 para que el mes por defecto y las claves de mes de
    // los movimientos de prueba sean predecibles.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-10T12:00:00.000Z'));

    listarAdminsMock = vi.fn().mockResolvedValue([]);
    listarDesdeMock = vi.fn().mockResolvedValue([]);

    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { listarAdmins: listarAdminsMock } },
        { provide: MovimientoAdminService, useValue: { listarDesde: listarDesdeMock } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('se crea correctamente y pide los admins y los movimientos al iniciar', async () => {
    crear();
    expect(component.cargando()).toBe(true);
    await fixture.whenStable();

    expect(listarAdminsMock).toHaveBeenCalled();
    expect(listarDesdeMock).toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    listarAdminsMock.mockRejectedValue({ code: 'unavailable' });
    crear();
    await fixture.whenStable();
    expect(component.error()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
  });

  it('sin admins asignados, muestra el estado vacío', async () => {
    crear();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Todavía no asignaste ningún admin');
  });

  it('arranca en el mes actual', async () => {
    crear();
    await fixture.whenStable();
    expect(component.mesElegido()).toBe('2026-09');
  });

  describe('resumenDelMes', () => {
    beforeEach(async () => {
      listarAdminsMock.mockResolvedValue([admin({ uid: 'admin-1' }), admin({ uid: 'admin-2', nombre: 'Gonzalo' })]);
      listarDesdeMock.mockResolvedValue([
        movimiento({ adminUid: 'admin-1', tipo: 'compra', monto: 10_000, puntos: 1000, fecha: '2026-09-01T12:00:00.000Z' }),
        movimiento({ adminUid: 'admin-1', tipo: 'compra', monto: 5_000, puntos: 500, fecha: '2026-09-02T12:00:00.000Z' }),
        movimiento({ adminUid: 'admin-1', tipo: 'ajustePuntos', monto: null, puntos: -200, fecha: '2026-09-03T12:00:00.000Z' }),
        movimiento({ adminUid: 'admin-1', tipo: 'activarSocio', monto: null, puntos: null, fecha: '2026-09-04T12:00:00.000Z' }),
        movimiento({ adminUid: 'admin-1', tipo: 'desactivarSocio', monto: null, puntos: null, fecha: '2026-09-05T12:00:00.000Z' }),
        movimiento({ adminUid: 'admin-1', tipo: 'eliminarSocio', monto: null, puntos: null, fecha: '2026-09-06T12:00:00.000Z' }),
        // De otro mes: no debería contar en el resumen de septiembre.
        movimiento({ adminUid: 'admin-1', tipo: 'compra', monto: 99_999, fecha: '2026-08-15T12:00:00.000Z' }),
      ]);
      crear();
      await fixture.whenStable();
    });

    it('incluye a TODOS los admins, aunque no hayan tenido movimientos ese mes', () => {
      const resumen = component.resumenDelMes();
      expect(resumen.map((r) => r.admin.uid)).toEqual(['admin-1', 'admin-2']);
      expect(resumen.find((r) => r.admin.uid === 'admin-2')?.movimientos).toEqual([]);
    });

    it('suma compras y ajustes, y cuenta altas/bajas/borrados, solo del mes elegido', () => {
      const fila = component.resumenDelMes().find((r) => r.admin.uid === 'admin-1')!;
      expect(fila.compras).toEqual({ cantidad: 2, total: 15_000 });
      expect(fila.ajustes).toEqual({ cantidad: 1, puntos: -200 });
      expect(fila.activaciones).toBe(1);
      expect(fila.desactivaciones).toBe(1);
      expect(fila.borrados).toBe(1);
      expect(fila.movimientos).toHaveLength(6); // no cuenta la compra de agosto
    });

    it('cambiar el mes recalcula el resumen', () => {
      component.mesElegido.set('2026-08');
      const fila = component.resumenDelMes().find((r) => r.admin.uid === 'admin-1')!;
      expect(fila.compras).toEqual({ cantidad: 1, total: 99_999 });
      expect(fila.movimientos).toHaveLength(1);
    });

    it('ordena los movimientos del más nuevo al más viejo', () => {
      const fila = component.resumenDelMes().find((r) => r.admin.uid === 'admin-1')!;
      const fechas = fila.movimientos.map((m) => m.fecha);
      expect(fechas).toEqual([...fechas].sort().reverse());
    });
  });

  describe('alternarExpandido', () => {
    beforeEach(async () => {
      crear();
      await fixture.whenStable();
    });

    it('despliega y vuelve a plegar', () => {
      expect(component.expandidos().has('admin-1')).toBe(false);
      component.alternarExpandido('admin-1');
      expect(component.expandidos().has('admin-1')).toBe(true);
      component.alternarExpandido('admin-1');
      expect(component.expandidos().has('admin-1')).toBe(false);
    });
  });

  describe('etiquetaTipo / esSensible', () => {
    beforeEach(() => crear());

    it('traduce cada tipo a un texto legible', () => {
      expect(component.etiquetaTipo('compra')).toBe('Compra');
      expect(component.etiquetaTipo('ajustePuntos')).toBe('Ajuste de puntos');
      expect(component.etiquetaTipo('activarSocio')).toBe('Alta');
      expect(component.etiquetaTipo('desactivarSocio')).toBe('Baja');
      expect(component.etiquetaTipo('eliminarSocio')).toBe('Borrado');
    });

    it('marca como sensibles solo desactivar y borrar', () => {
      expect(component.esSensible('desactivarSocio')).toBe(true);
      expect(component.esSensible('eliminarSocio')).toBe(true);
      expect(component.esSensible('compra')).toBe(false);
      expect(component.esSensible('ajustePuntos')).toBe(false);
      expect(component.esSensible('activarSocio')).toBe(false);
    });
  });
});
