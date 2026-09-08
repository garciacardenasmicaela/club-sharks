import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AppUser } from '../../../core/models/user.model';
import { Coupon } from '../../../core/models/coupon.model';
import { Reward } from '../../../core/models/reward.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { RewardService } from '../../../core/services/reward.service';
import { PremiosComponent } from './premios.component';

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
    puntosDisponibles: 1000,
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

function premioBase(overrides: Partial<Reward> = {}): Reward {
  return {
    id: 'premio-1',
    nombre: 'Remera Sharks',
    descripcion: 'Remera oficial',
    costoPuntos: 500,
    stock: null,
    activo: true,
    fotoUrl: null,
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

describe('PremiosComponent', () => {
  let fixture: ComponentFixture<PremiosComponent>;
  let component: PremiosComponent;
  let listarMock: ReturnType<typeof vi.fn>;
  let canjearMock: ReturnType<typeof vi.fn>;
  let recargarFichaMock: ReturnType<typeof vi.fn>;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;
  let estaVerificadoSignal: ReturnType<typeof signal<boolean>>;
  let alerts: AlertService;

  function crear() {
    fixture = TestBed.createComponent(PremiosComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    listarMock = vi.fn().mockResolvedValue([]);
    canjearMock = vi.fn();
    appUserSignal = signal<AppUser | null>(fichaBase());
    estaVerificadoSignal = signal(true);
    recargarFichaMock = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            appUser: appUserSignal,
            estaVerificado: estaVerificadoSignal,
            recargarFicha: recargarFichaMock,
          },
        },
        { provide: RewardService, useValue: { listar: listarMock } },
        { provide: CouponService, useValue: { canjear: canjearMock } },
      ],
    });
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  it('al construirse, refresca la ficha y carga el catálogo activo', async () => {
    crear();
    await fixture.whenStable();

    expect(recargarFichaMock).toHaveBeenCalled();
    expect(listarMock).toHaveBeenCalledWith(true);
    expect(component.cargando()).toBe(false);
  });

  it('muestra la foto del premio debajo del título cuando tiene una cargada', async () => {
    listarMock.mockResolvedValue([premioBase({ fotoUrl: 'https://ejemplo.com/medias.jpg' })]);
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.reward-photo');
    expect(img.src).toBe('https://ejemplo.com/medias.jpg');
  });

  it('sin foto cargada, no muestra ningún <img>', async () => {
    listarMock.mockResolvedValue([premioBase({ fotoUrl: null })]);
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.reward-photo')).toBeNull();
  });

  it('si falla la carga, muestra el mensaje de error', async () => {
    listarMock.mockRejectedValue(new Error('catálogo caído'));
    crear();
    await fixture.whenStable();

    expect(component.error()).toBe('catálogo caído');
    expect(component.cargando()).toBe(false);
  });

  it('saldo() refleja los puntos disponibles del socio logueado', () => {
    crear();
    expect(component.saldo()).toBe(1000);

    appUserSignal.set(fichaBase({ puntosDisponibles: 250 }));
    expect(component.saldo()).toBe(250);
  });

  it('saldo() es 0 sin sesión', () => {
    appUserSignal.set(null);
    crear();
    expect(component.saldo()).toBe(0);
  });

  describe('puedeCanjear', () => {
    it('true si está verificado y el saldo alcanza', () => {
      crear();
      expect(component.puedeCanjear(premioBase({ costoPuntos: 500 }))).toBe(true);
    });

    it('false si no está verificado, aunque el saldo alcance', () => {
      estaVerificadoSignal.set(false);
      crear();
      expect(component.puedeCanjear(premioBase({ costoPuntos: 500 }))).toBe(false);
    });

    it('false si el saldo no alcanza', () => {
      crear();
      expect(component.puedeCanjear(premioBase({ costoPuntos: 5000 }))).toBe(false);
    });
  });

  describe('canjear', () => {
    it('sin socio logueado, no hace nada', async () => {
      appUserSignal.set(null);
      crear();
      await fixture.whenStable();

      await component.canjear(premioBase());
      expect(canjearMock).not.toHaveBeenCalled();
    });

    it('con un canje en curso, ignora el pedido', async () => {
      crear();
      await fixture.whenStable();
      component.canjeando.set('otro-premio');

      await component.canjear(premioBase());
      expect(canjearMock).not.toHaveBeenCalled();
    });

    it('en éxito, avisa por AlertService con el código y refresca ficha y catálogo', async () => {
      crear();
      await fixture.whenStable();
      const cupon = cuponBase();
      canjearMock.mockResolvedValue(cupon);
      recargarFichaMock.mockClear();
      listarMock.mockClear();

      await component.canjear(premioBase());

      expect(canjearMock).toHaveBeenCalledWith(fichaBase(), premioBase());
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain(cupon.codigo);
      expect(alerts.pedido()?.mensaje).toContain(cupon.rewardNombre);
      expect(recargarFichaMock).toHaveBeenCalled();
      expect(listarMock).toHaveBeenCalledWith(true);
      expect(component.canjeando()).toBeNull();
    });

    it('en error, avisa por AlertService y no confirma ningún cupón', async () => {
      crear();
      await fixture.whenStable();
      canjearMock.mockRejectedValue(new Error('sin stock'));

      await component.canjear(premioBase());

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('sin stock');
      expect(component.canjeando()).toBeNull();
    });
  });

  it('el botón de canjear dispara canjear() con el premio de la tarjeta', async () => {
    listarMock.mockResolvedValue([premioBase()]);
    canjearMock.mockResolvedValue(cuponBase());
    crear();
    await fixture.whenStable();
    fixture.detectChanges();

    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('.primary-action');
    expect(boton.disabled).toBe(false);
    boton.click();

    expect(canjearMock).toHaveBeenCalled();
  });
});
