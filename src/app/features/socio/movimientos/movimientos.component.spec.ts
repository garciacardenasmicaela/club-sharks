import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppUser } from '../../../core/models/user.model';
import { Transaction } from '../../../core/models/transaction.model';
import { AuthService } from '../../../core/services/auth.service';
import { PointsService } from '../../../core/services/points.service';
import { MovimientosComponent } from './movimientos.component';

function socioBase(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'socio-1',
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '3815551234',
    fechaNacimiento: '1990-01-01',
    email: 'ana@test.com',
    role: 'socio',
    tier: 'cobre',
    puntosDisponibles: 1200,
    puntosVigentes: 5000,
    puntosHistoricos: 5000,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2025-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

function movimiento(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 't1',
    uid: 'socio-1',
    tipo: 'compra',
    monto: 1000,
    puntos: 100,
    descripcion: 'Compra por $1.000',
    operadorUid: 'op-1',
    fecha: '2026-01-10T12:00:00.000Z',
    ...overrides,
  };
}

describe('MovimientosComponent', () => {
  let fixture: ComponentFixture<MovimientosComponent>;
  let component: MovimientosComponent;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;
  let historialMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(MovimientosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    appUserSignal = signal<AppUser | null>(socioBase());
    historialMock = vi.fn().mockResolvedValue([]);

    TestBed.configureTestingModule({
      imports: [MovimientosComponent],
      providers: [
        { provide: AuthService, useValue: { appUser: appUserSignal } },
        { provide: PointsService, useValue: { historial: historialMock } },
      ],
    });
  });

  it('se crea correctamente y pide el historial del socio logueado', () => {
    crear();
    expect(historialMock).toHaveBeenCalledWith('socio-1');
  });

  it('arranca cargando', () => {
    crear();
    expect(component.cargando()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Cargando movimientos');
  });

  it('sin usuario logueado, no llama al servicio y deja de cargar directamente', () => {
    appUserSignal.set(null);
    crear();
    expect(historialMock).not.toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
  });

  it('sin movimientos, muestra el estado vacío', async () => {
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Todavía no registraste movimientos.');
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    historialMock.mockRejectedValue({ code: 'permission-denied' });
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.error()).toBe('No tenés permisos para hacer esta operación.');
    expect(fixture.nativeElement.querySelector('.alert.error')).toBeTruthy();
  });

  describe('con movimientos cargados', () => {
    beforeEach(async () => {
      historialMock.mockResolvedValue([
        movimiento({ id: 't1', puntos: 100 }),
        movimiento({ id: 't2', puntos: -30, monto: null }),
        movimiento({ id: 't3', puntos: -20, monto: null }),
      ]);
      appUserSignal.set(socioBase({ puntosVigentes: 5000, puntosDisponibles: 1200 }));
      crear();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('renderiza una fila por movimiento', () => {
      const filas = fixture.nativeElement.querySelectorAll('tbody tr');
      expect(filas.length).toBe(3);
    });

    it('vigentes/disponibles salen de la ficha del socio', () => {
      expect(component.vigentes()).toBe(5000);
      expect(component.disponibles()).toBe(1200);
    });

    it('utilizados suma el valor absoluto de los puntos negativos', () => {
      expect(component.utilizados()).toBe(50);
    });

    it('un movimiento sin monto (canje) muestra un guion', () => {
      const filas: NodeListOf<HTMLTableRowElement> = fixture.nativeElement.querySelectorAll('tbody tr');
      expect(filas[1].textContent).toContain('—');
    });
  });
});
