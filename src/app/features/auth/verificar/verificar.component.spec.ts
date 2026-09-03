import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppUser } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { VerificarComponent } from './verificar.component';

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
    emailVerificado: false,
    ultimaCompra: null,
    creadoEn: '2026-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('VerificarComponent', () => {
  let fixture: ComponentFixture<VerificarComponent>;
  let component: VerificarComponent;
  let appUser: ReturnType<typeof vi.fn>;
  let estaVerificado: ReturnType<typeof vi.fn>;
  let verificarCodigoMock: ReturnType<typeof vi.fn>;
  let reenviarVerificacionMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(VerificarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    appUser = vi.fn().mockReturnValue(fichaBase());
    estaVerificado = vi.fn().mockReturnValue(false);
    verificarCodigoMock = vi.fn();
    reenviarVerificacionMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [VerificarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            appUser,
            estaVerificado,
            verificarCodigo: verificarCodigoMock,
            reenviarVerificacion: reenviarVerificacionMock,
          },
        },
      ],
    });
    navigateMock = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    document.body.classList.remove('tema-portal');
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  it('aplica el tema tema-portal al body (el mismo fondo claro que el resto del rediseño)', () => {
    crear();
    expect(document.body.classList.contains('tema-portal')).toBe(true);
  });

  it('muestra el correo del socio logueado', () => {
    crear();
    expect(fixture.nativeElement.textContent).toContain('ana@test.com');
  });

  describe('cuenta ya verificada', () => {
    beforeEach(() => {
      estaVerificado.mockReturnValue(true);
      crear();
    });

    it('muestra el aviso de cuenta verificada y no el formulario de código', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Tu cuenta ya está verificada.');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
    });

    it('irAlPanel navega a /socio', () => {
      component.irAlPanel();
      expect(navigateMock).toHaveBeenCalledWith(['/socio']);
    });

    it('clickear "Ir a mi panel" navega a /socio', () => {
      const botones: HTMLButtonElement[] = fixture.nativeElement.querySelectorAll('button');
      const boton = Array.from(botones).find((b) => b.textContent?.includes('Ir a mi panel'));
      boton?.click();
      expect(navigateMock).toHaveBeenCalledWith(['/socio']);
    });
  });

  describe('cuenta sin verificar', () => {
    beforeEach(() => crear());

    it('muestra el formulario de código', () => {
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    describe('verificar', () => {
      it('con un código incompleto, no llama a AuthService', async () => {
        component.codigo.set('123');
        await component.verificar();
        expect(verificarCodigoMock).not.toHaveBeenCalled();
      });

      it('con un código de 6 dígitos válido, verifica y navega a /socio', async () => {
        verificarCodigoMock.mockResolvedValue(undefined);
        component.codigo.set('123456');

        await component.verificar();

        expect(verificarCodigoMock).toHaveBeenCalledWith('123456');
        expect(navigateMock).toHaveBeenCalledWith(['/socio']);
        expect(component.verificando()).toBe(false);
      });

      it('si el código es incorrecto, muestra el error traducido y no navega', async () => {
        verificarCodigoMock.mockRejectedValue({ code: 'auth/invalid-credential' });
        component.codigo.set('123456');

        await component.verificar();

        expect(component.error()).toBe('El correo o la contraseña no son correctos.');
        expect(navigateMock).not.toHaveBeenCalled();
        expect(component.verificando()).toBe(false);
      });

      it('no hace nada si ya hay una verificación en curso', async () => {
        verificarCodigoMock.mockReturnValue(new Promise(() => {}));
        component.codigo.set('123456');

        const primeraLlamada = component.verificar();
        await component.verificar();

        expect(verificarCodigoMock).toHaveBeenCalledTimes(1);
        void primeraLlamada;
      });
    });

    describe('reenviar', () => {
      it('reenvía el código y muestra el aviso de éxito', async () => {
        reenviarVerificacionMock.mockResolvedValue(undefined);

        await component.reenviar();

        expect(reenviarVerificacionMock).toHaveBeenCalled();
        expect(component.aviso()).toBe('Listo, te reenviamos el código de verificación.');
        expect(component.reenviando()).toBe(false);
      });

      it('si falla el reenvío, muestra el error traducido', async () => {
        reenviarVerificacionMock.mockRejectedValue({ code: 'auth/too-many-requests' });

        await component.reenviar();

        expect(component.error()).toBe('Demasiados intentos. Esperá unos minutos y probá de nuevo.');
        expect(component.aviso()).toBe('');
      });

      it('limpia error y aviso previos al reintentar', async () => {
        component.error.set('error viejo');
        component.aviso.set('aviso viejo');
        reenviarVerificacionMock.mockResolvedValue(undefined);

        const promesa = component.reenviar();
        expect(component.error()).toBe('');
        expect(component.aviso()).toBe('');
        await promesa;
      });
    });

    it('ocupado() es true mientras se verifica o se reenvía', async () => {
      expect(component.ocupado()).toBe(false);

      verificarCodigoMock.mockReturnValue(new Promise(() => {}));
      component.codigo.set('123456');
      const promesa = component.verificar();
      expect(component.ocupado()).toBe(true);
      void promesa;
    });

    it('con ocupado() en true, reenviar() no llama a AuthService', async () => {
      verificarCodigoMock.mockReturnValue(new Promise(() => {}));
      component.codigo.set('123456');
      void component.verificar();

      await component.reenviar();

      expect(reenviarVerificacionMock).not.toHaveBeenCalled();
    });

    it('marca el error solo cuando el campo fue tocado y el código está incompleto', () => {
      component.codigo.set('123');
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('El código tiene que tener 6 dígitos.');

      component.codigoTocado.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('El código tiene que tener 6 dígitos.');
    });

    it('el botón de verificar está deshabilitado hasta cargar los 6 dígitos', () => {
      const submit = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
      expect(submit.disabled).toBe(true);

      component.codigo.set('123456');
      fixture.detectChanges();
      expect(submit.disabled).toBe(false);
    });
  });
});
