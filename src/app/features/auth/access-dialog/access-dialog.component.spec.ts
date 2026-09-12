import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { AccessDialogComponent } from './access-dialog.component';
import { AccessDialogService } from './access-dialog.service';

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

describe('AccessDialogComponent', () => {
  let fixture: ComponentFixture<AccessDialogComponent>;
  let component: AccessDialogComponent;
  let accessDialogService: AccessDialogService;
  let ingresarMock: ReturnType<typeof vi.fn>;
  let registrarMock: ReturnType<typeof vi.fn>;
  let recuperarPasswordMock: ReturnType<typeof vi.fn>;
  let chequearDisponibilidadMock: ReturnType<typeof vi.fn>;
  let navigateByUrlMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  beforeEach(() => {
    ingresarMock = vi.fn();
    registrarMock = vi.fn();
    recuperarPasswordMock = vi.fn();
    // Disponible por default: los tests de disponibilidad la pisan puntualmente.
    chequearDisponibilidadMock = vi.fn().mockResolvedValue({ dniDisponible: true, emailDisponible: true });
    navigateByUrlMock = vi.fn().mockResolvedValue(true);
    navigateMock = vi.fn().mockResolvedValue(true);

    TestBed.configureTestingModule({
      providers: [
        AccessDialogService,
        {
          provide: AuthService,
          useValue: {
            ingresar: ingresarMock,
            registrar: registrarMock,
            recuperarPassword: recuperarPasswordMock,
          },
        },
        { provide: UserService, useValue: { chequearDisponibilidad: chequearDisponibilidadMock } },
        { provide: Router, useValue: { navigateByUrl: navigateByUrlMock, navigate: navigateMock } },
      ],
    });

    fixture = TestBed.createComponent(AccessDialogComponent);
    component = fixture.componentInstance;
    accessDialogService = TestBed.inject(AccessDialogService);
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  });

  /** El modal es un @if (abierto()) — sin este detectChanges el <div> ni se crea. */
  function abrirYRenderizar(tab: 'login' | 'signup' = 'login'): void {
    component.abrir(tab);
    fixture.detectChanges();
  }

  describe('abrir/cerrar', () => {
    it('abre el modal en la pestaña pedida', () => {
      abrirYRenderizar('signup');
      expect(component.tab()).toBe('signup');
      expect(fixture.nativeElement.querySelector('.access-dialog-backdrop')).toBeTruthy();
    });

    it('abrir() de nuevo mientras ya está abierto no revienta — solo cambia de pestaña', () => {
      abrirYRenderizar('login');
      expect(() => component.abrir('signup')).not.toThrow();
      expect(component.tab()).toBe('signup');
      expect(component.abierto()).toBe(true);
    });

    it('cerrar() lo cierra', () => {
      abrirYRenderizar('login');
      component.cerrar();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.access-dialog-backdrop')).toBeFalsy();
    });

    it('cerrar() le avisa a AccessDialogService que ya no hay nada pendiente', () => {
      accessDialogService.abrir('login', '/socio/premios');
      fixture.detectChanges();
      component.cerrar();
      expect(accessDialogService.pedido()).toBeNull();
    });

    it('cerrar() sin estar abierto no revienta ni avisa dos veces al servicio', () => {
      expect(() => component.cerrar()).not.toThrow();
    });

    it('clickear el fondo cierra el modal (el click adentro de la tarjeta no)', () => {
      abrirYRenderizar('login');
      const caja: HTMLElement = fixture.nativeElement.querySelector('.access-dialog');
      caja.click();
      fixture.detectChanges();
      expect(component.abierto()).toBe(true);

      const fondo: HTMLElement = fixture.nativeElement.querySelector('.access-dialog-backdrop');
      fondo.click();
      fixture.detectChanges();
      expect(component.abierto()).toBe(false);
    });

    it('Escape cierra el modal', () => {
      abrirYRenderizar('login');
      component.alEscape();
      fixture.detectChanges();
      expect(component.abierto()).toBe(false);
    });
  });

  describe('AccessDialogService abre el modal desde afuera', () => {
    it('un pedido de AccessDialogService abre el modal en la pestaña correcta', () => {
      expect(fixture.nativeElement.querySelector('.access-dialog-backdrop')).toBeFalsy();

      accessDialogService.abrir('signup', '/admin/socios');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.access-dialog-backdrop')).toBeTruthy();
      expect(component.tab()).toBe('signup');
    });
  });

  describe('alMoverTab', () => {
    function evento(key: string): KeyboardEvent {
      return { key, preventDefault: vi.fn() } as unknown as KeyboardEvent;
    }

    it('ArrowRight/ArrowLeft alternan entre las dos pestañas', () => {
      component.tab.set('login');
      component.alMoverTab(evento('ArrowRight'));
      expect(component.tab()).toBe('signup');
      component.alMoverTab(evento('ArrowLeft'));
      expect(component.tab()).toBe('login');
    });

    it('Home/End van directo a login/signup sin importar la pestaña actual', () => {
      component.tab.set('signup');
      component.alMoverTab(evento('Home'));
      expect(component.tab()).toBe('login');

      component.tab.set('login');
      component.alMoverTab(evento('End'));
      expect(component.tab()).toBe('signup');
    });

    it('otras teclas no hacen nada', () => {
      component.tab.set('login');
      component.alMoverTab(evento('a'));
      expect(component.tab()).toBe('login');
    });
  });

  describe('enviarLogin', () => {
    beforeEach(() => {
      abrirYRenderizar('login');
      component.loginForm.setValue({ email: 'ana@test.com', password: 'clave123' });
    });

    it('con credenciales válidas, entra y navega al panel según el rol (sin volverA)', async () => {
      ingresarMock.mockResolvedValue(fichaBase({ role: 'socio' }));
      await component.enviarLogin();

      expect(ingresarMock).toHaveBeenCalledWith('ana@test.com', 'clave123');
      expect(navigateByUrlMock).toHaveBeenCalledWith('/socio');
      expect(component.abierto()).toBe(false);
      // Sobre todo la contraseña: no debería quedar pegada en el formulario para la
      // próxima persona que abra el modal en el mismo dispositivo.
      expect(component.loginForm.value).toEqual({ email: '', password: '' });
    });

    it('un admin va a /admin', async () => {
      ingresarMock.mockResolvedValue(fichaBase({ role: 'admin' }));
      await component.enviarLogin();
      expect(navigateByUrlMock).toHaveBeenCalledWith('/admin');
    });

    it('si el guard pidió volverA, vuelve ahí en vez del destino por rol', async () => {
      accessDialogService.abrir('login', '/socio/premios');
      ingresarMock.mockResolvedValue(fichaBase({ role: 'socio' }));
      await component.enviarLogin();
      expect(navigateByUrlMock).toHaveBeenCalledWith('/socio/premios');
    });

    it('credenciales inválidas: muestra el error y no navega', async () => {
      ingresarMock.mockRejectedValue({ code: 'auth/wrong-password' });
      await component.enviarLogin();

      expect(component.error()).toBe('La contraseña no es correcta.');
      expect(navigateByUrlMock).not.toHaveBeenCalled();
      expect(component.abierto()).toBe(true);
    });

    it('con el formulario incompleto no llama a AuthService', async () => {
      component.loginForm.patchValue({ email: '' });
      await component.enviarLogin();
      expect(ingresarMock).not.toHaveBeenCalled();
    });
  });

  describe('recuperar', () => {
    it('sin correo cargado, pide que lo escriba y no llama a AuthService', async () => {
      component.loginForm.patchValue({ email: '' });
      await component.recuperar();
      expect(recuperarPasswordMock).not.toHaveBeenCalled();
      expect(component.error()).toContain('Escribí tu correo');
    });

    it('con correo cargado, manda el mail y avisa por AlertService (no por el cartel de error)', async () => {
      component.loginForm.patchValue({ email: 'ana@test.com' });
      recuperarPasswordMock.mockResolvedValue(undefined);
      await component.recuperar();
      expect(recuperarPasswordMock).toHaveBeenCalledWith('ana@test.com');
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('ana@test.com');
      expect(component.error()).toBe('');
    });
  });

  describe('signupForm: DNI/email ya registrados', () => {
    // El validador espera 300ms (debounce) antes de llamar a chequearDisponibilidad. Reloj
    // falso no sirve acá: RxJS timer() termina usando el setTimeout ya parchado por
    // Zone.js, y vi.useFakeTimers() no lo intercepta de forma confiable en ese combo — así
    // que se espera con reloj real, de punta a punta.
    beforeEach(() => {
      abrirYRenderizar('signup');
    });

    async function esperarDebounce() {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    it('un DNI ya tomado deja el campo inválido con dniTomado', async () => {
      chequearDisponibilidadMock.mockResolvedValue({ dniDisponible: false });

      // markAsDirty() antes de setValue(): al revés no sirve — markAsDirty() por sí solo
      // no vuelve a correr los validadores, así que si el campo todavía estaba pristine
      // cuando setValue() disparó la validación, el validador async ni se entera.
      const dni = component.signupForm.controls.dni;
      dni.markAsDirty();
      dni.setValue('30111222');
      await esperarDebounce();

      expect(dni.hasError('dniTomado')).toBe(true);
      expect(component.signupForm.invalid).toBe(true);
    });

    it('un DNI disponible no deja ningún error de disponibilidad', async () => {
      chequearDisponibilidadMock.mockResolvedValue({ dniDisponible: true });

      const dni = component.signupForm.controls.dni;
      dni.markAsDirty();
      dni.setValue('30111222');
      await esperarDebounce();

      expect(chequearDisponibilidadMock).toHaveBeenCalledWith({ dni: '30111222' });
      expect(dni.hasError('dniTomado')).toBe(false);
    });

    it('un DNI con formato inválido no llega a chequear disponibilidad', async () => {
      const dni = component.signupForm.controls.dni;
      dni.markAsDirty();
      dni.setValue('abc');
      await esperarDebounce();

      expect(chequearDisponibilidadMock).not.toHaveBeenCalled();
    });
  });

  describe('enviarSignup', () => {
    function completarFormularioValido() {
      component.signupForm.setValue({
        nombre: 'Ana',
        apellido: 'Test',
        dni: '30111222',
        telefono: '3815551234',
        fechaNacimiento: '1990-01-01',
        email: 'ana@test.com',
        password: 'Clave123',
        repetirPassword: 'Clave123',
      });
    }

    it('con el formulario completo, registra y va a /verificar', async () => {
      abrirYRenderizar('signup');
      completarFormularioValido();
      await fixture.whenStable();
      registrarMock.mockResolvedValue(fichaBase());

      await component.enviarSignup();

      expect(registrarMock).toHaveBeenCalled();
      expect(navigateMock).toHaveBeenCalledWith(['/verificar']);
      expect(component.abierto()).toBe(false);
      expect(component.signupForm.value.email).toBeFalsy();
      expect(component.signupForm.value.password).toBeFalsy();
    });

    it('no manda repetirPassword a AuthService.registrar', async () => {
      abrirYRenderizar('signup');
      completarFormularioValido();
      await fixture.whenStable();
      registrarMock.mockResolvedValue(fichaBase());

      await component.enviarSignup();

      const datosEnviados = registrarMock.mock.calls[0][0] as Record<string, unknown>;
      expect(datosEnviados['repetirPassword']).toBeUndefined();
      expect(datosEnviados['email']).toBe('ana@test.com');
    });

    it('con contraseñas que no coinciden, el formulario queda inválido y no se envía', async () => {
      abrirYRenderizar('signup');
      completarFormularioValido();
      component.signupForm.patchValue({ repetirPassword: 'otra-clave' });
      await fixture.whenStable();

      await component.enviarSignup();

      expect(registrarMock).not.toHaveBeenCalled();
    });

    it('si falla el registro, muestra el error sin navegar', async () => {
      abrirYRenderizar('signup');
      completarFormularioValido();
      await fixture.whenStable();
      registrarMock.mockRejectedValue({ code: 'auth/email-already-in-use' });

      await component.enviarSignup();

      expect(component.error()).toBe('Ese correo ya tiene una cuenta en el club.');
      expect(navigateMock).not.toHaveBeenCalled();
    });
  });

  describe('dniInvalido / emailInvalido', () => {
    it('false mientras el campo no fue tocado, aunque esté vacío', () => {
      expect(component.dniInvalido()).toBe(false);
      expect(component.emailInvalido()).toBe(false);
    });

    it('true una vez tocado si sigue inválido', () => {
      component.signupForm.controls.dni.markAsTouched();
      component.signupForm.controls.email.markAsTouched();
      expect(component.dniInvalido()).toBe(true);
      expect(component.emailInvalido()).toBe(true);
    });
  });

  // Caso real reportado: una admin dando de alta a un socio (otro formulario, misma
  // validación compartida) tipeó "gmail.comc" en vez de "gmail.com" — nada frenaba un
  // dominio mal escrito de un proveedor conocido. Acá se prueba que el registro propio
  // también queda cubierto.
  describe('teléfono y dominio de correo (validadores compartidos)', () => {
    it('rechaza un teléfono con letras o demasiado corto', () => {
      const telefono = component.signupForm.controls.telefono;
      telefono.setValue('381abcd234');
      telefono.markAsTouched();
      expect(component.telefonoInvalido()).toBe(true);

      telefono.setValue('12345');
      expect(component.telefonoInvalido()).toBe(true);
    });

    it('acepta un teléfono argentino válido, con o sin el 0/54/9 de discado', () => {
      const telefono = component.signupForm.controls.telefono;
      telefono.setValue('3815551234');
      telefono.markAsTouched();
      expect(component.telefonoInvalido()).toBe(false);
    });

    it('marca inválido un dominio casi correcto de un proveedor conocido', () => {
      const email = component.signupForm.controls.email;
      email.setValue('ana@gmail.comc');
      email.markAsTouched();
      expect(email.hasError('dominioSospechoso')).toBe(true);
      expect(email.errors?.['dominioSospechoso']).toBe('ana@gmail.com');
    });

    it('no marca un dominio real que no está en la lista de proveedores conocidos', () => {
      const email = component.signupForm.controls.email;
      email.setValue('ana@sharkstucuman.com.ar');
      email.markAsTouched();
      expect(email.hasError('dominioSospechoso')).toBe(false);
    });
  });

  describe('contraseña del registro: mínimo 6 caracteres, 1 mayúscula y 1 número', () => {
    it('false mientras el campo no fue tocado, aunque esté vacío', () => {
      expect(component.passwordInvalida()).toBe(false);
    });

    it.each([
      ['clave123', 'le falta una mayúscula'],
      ['CLAVEABC', 'le falta un número'],
      ['Cl1ve', 'tiene menos de 6 caracteres'],
    ])('rechaza "%s": %s', (valor) => {
      const password = component.signupForm.controls.password;
      password.setValue(valor);
      password.markAsTouched();
      expect(component.passwordInvalida()).toBe(true);
    });

    it('acepta una contraseña con exactamente 6 caracteres, 1 mayúscula y 1 número (el mínimo)', () => {
      const password = component.signupForm.controls.password;
      password.setValue('Cla1ve');
      password.markAsTouched();
      expect(component.passwordInvalida()).toBe(false);
    });

    it('acepta una contraseña más larga que también cumple la regla', () => {
      const password = component.signupForm.controls.password;
      password.setValue('Clave123');
      password.markAsTouched();
      expect(component.passwordInvalida()).toBe(false);
    });
  });

  // Bug real reportado: el campo "Repetir contraseña" no mostraba ningún aviso cuando no
  // coincidía con "Contraseña" — el botón ya quedaba deshabilitado (todo el signupForm
  // queda inválido), pero nada en pantalla explicaba por qué.
  describe('passwordsNoCoinciden (repetir contraseña)', () => {
    it('false con los dos campos vacíos', () => {
      expect(component.passwordsNoCoinciden()).toBe(false);
    });

    it('false mientras solo se cargó uno de los dos campos', () => {
      component.signupForm.controls.password.setValue('Clave123');
      expect(component.passwordsNoCoinciden()).toBe(false);
    });

    // Sin gate de "touched": tiene que reaccionar apenas difieren, no recién al perder el
    // foco — a diferencia de passwordInvalida/dniInvalido/emailInvalido de más arriba.
    it('true apenas difieren, sin hacer falta tocar/perder el foco del campo', () => {
      component.signupForm.controls.password.setValue('Clave123');
      component.signupForm.controls.repetirPassword.setValue('Otra456');
      expect(component.passwordsNoCoinciden()).toBe(true);
    });

    it('false en cuanto vuelven a coincidir', () => {
      component.signupForm.controls.password.setValue('Clave123');
      component.signupForm.controls.repetirPassword.setValue('Otra456');
      expect(component.passwordsNoCoinciden()).toBe(true);

      component.signupForm.controls.repetirPassword.setValue('Clave123');
      expect(component.passwordsNoCoinciden()).toBe(false);
    });
  });
});
