import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppUser } from '../../../core/models/user.model';
import { Coupon } from '../../../core/models/coupon.model';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { CuponesComponent } from './cupones.component';

function fichaBase(overrides: Partial<AppUser> = {}): AppUser {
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

function cuponBase(overrides: Partial<Coupon> = {}): Coupon {
  return {
    codigo: 'SHARK-1111',
    uid: 'socio-1',
    socioNombre: 'Ana Test',
    tipo: 'premio',
    rewardId: 'premio-1',
    rewardNombre: 'Remera Sharks',
    costoPuntos: 500,
    descuentoPorcentaje: null,
    estado: 'disponible',
    creadoEn: '2026-01-01T00:00:00.000Z',
    vencimiento: '2026-04-01T00:00:00.000Z',
    usadoEn: null,
    usadoPorUid: null,
    ...overrides,
  };
}

describe('CuponesComponent', () => {
  let fixture: ComponentFixture<CuponesComponent>;
  let component: CuponesComponent;
  let misCuponesMock: ReturnType<typeof vi.fn>;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;

  function crear() {
    fixture = TestBed.createComponent(CuponesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    misCuponesMock = vi.fn().mockResolvedValue([]);
    appUserSignal = signal<AppUser | null>(fichaBase());

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { appUser: appUserSignal } },
        { provide: CouponService, useValue: { misCupones: misCuponesMock } },
      ],
    });
  });

  it('se crea correctamente y arranca cargando', () => {
    crear();
    expect(component).toBeTruthy();
  });

  it('sin sesión, no llama al servicio y deja de cargar', async () => {
    appUserSignal.set(null);
    crear();
    await fixture.whenStable();

    expect(misCuponesMock).not.toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
    expect(component.cupones()).toEqual([]);
  });

  it('carga los cupones del socio y termina de cargar', async () => {
    misCuponesMock.mockResolvedValue([cuponBase()]);
    crear();
    await fixture.whenStable();

    expect(misCuponesMock).toHaveBeenCalledWith('socio-1');
    expect(component.cargando()).toBe(false);
    expect(component.cupones().length).toBe(1);
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    misCuponesMock.mockRejectedValue(new Error('no se pudo leer'));
    crear();
    await fixture.whenStable();

    expect(component.error()).toBe('no se pudo leer');
    expect(component.cargando()).toBe(false);
  });

  describe('con cupones de distintos estados', () => {
    beforeEach(async () => {
      misCuponesMock.mockResolvedValue([
        cuponBase({ codigo: 'SHARK-A', estado: 'disponible' }),
        cuponBase({ codigo: 'SHARK-B', estado: 'disponible' }),
        cuponBase({ codigo: 'SHARK-C', estado: 'usado' }),
        cuponBase({ codigo: 'SHARK-D', estado: 'vencido' }),
      ]);
      crear();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('separa los cupones por estado en los computed', () => {
      expect(component.disponibles().length).toBe(2);
      expect(component.usados().length).toBe(1);
      expect(component.vencidos().length).toBe(1);
    });

    it('filtrados() arranca en disponible por default', () => {
      expect(component.filtro()).toBe('disponible');
      expect(component.filtrados().map((c) => c.codigo)).toEqual(['SHARK-A', 'SHARK-B']);
    });

    it('cambiar el filtro con los botones actualiza filtrados()', () => {
      const botones = fixture.nativeElement.querySelectorAll('.mini-tabs button') as NodeListOf<HTMLButtonElement>;
      botones[1].click();
      fixture.detectChanges();

      expect(component.filtro()).toBe('usado');
      expect(component.filtrados().map((c) => c.codigo)).toEqual(['SHARK-C']);
    });

    it('tituloVacio y copiaVacia cambian según el filtro activo', () => {
      expect(component.tituloVacio()).toBe('Sin cupones activos');

      component.filtro.set('usado');
      expect(component.tituloVacio()).toBe('Sin cupones utilizados');
      expect(component.copiaVacia()).toBe('Todavía no hay cupones en este estado.');
    });
  });

  describe('descripcion', () => {
    it('para un cupón de premio, muestra el nombre y el costo en créditos', () => {
      crear();
      const texto = component.descripcion(cuponBase({ tipo: 'premio', rewardNombre: 'Remera Sharks', costoPuntos: 500 }));
      expect(texto).toBe('Remera Sharks · 500 créditos');
    });

    it('para un cupón de cumpleaños, muestra el porcentaje de descuento', () => {
      crear();
      const texto = component.descripcion(cuponBase({ tipo: 'cumpleanos', descuentoPorcentaje: 15 }));
      expect(texto).toBe('15% OFF de regalo de cumpleaños');
    });
  });
});
