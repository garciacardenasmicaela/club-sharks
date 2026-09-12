import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { PerfilComponent } from './perfil.component';

function fichaBase(overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'socio-1',
    nombre: 'Ana',
    apellido: 'Test',
    dni: '30111222',
    telefono: '3815551234',
    fechaNacimiento: '1990-01-01',
    email: 'ana@test.com',
    role: 'socio',
    tier: 'gold',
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

describe('PerfilComponent', () => {
  let fixture: ComponentFixture<PerfilComponent>;
  let component: PerfilComponent;
  let actualizarMock: ReturnType<typeof vi.fn>;
  let cambiarEmailMock: ReturnType<typeof vi.fn>;
  let recargarFichaMock: ReturnType<typeof vi.fn>;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;
  let alerts: AlertService;

  function crear() {
    fixture = TestBed.createComponent(PerfilComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    actualizarMock = vi.fn().mockResolvedValue(undefined);
    cambiarEmailMock = vi.fn().mockResolvedValue(undefined);
    recargarFichaMock = vi.fn().mockResolvedValue(undefined);
    appUserSignal = signal<AppUser | null>(fichaBase());

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { appUser: appUserSignal, recargarFicha: recargarFichaMock, cambiarEmail: cambiarEmailMock },
        },
        { provide: UserService, useValue: { actualizar: actualizarMock } },
      ],
    });
  });

  it('se crea correctamente y precarga el formulario con teléfono y correo del socio', () => {
    crear();
    expect(component).toBeTruthy();
    expect(component.form.getRawValue()).toEqual({
      telefono: '3815551234',
      email: 'ana@test.com',
    });
  });

  it('nombre, apellido y DNI no son parte del formulario — quedan fijos, solo de lectura', () => {
    crear();
    expect(Object.keys(component.form.controls)).toEqual(['telefono', 'email']);
  });

  it('enmascara el DNI del socio', () => {
    crear();
    expect(component.dniEnmascarado()).toBe('•••• 1222');
  });

  it('nivel() devuelve el nombre legible del tier', () => {
    crear();
    expect(component.nivel('gold')).toBe('Gold');
  });

  it('fechaAlta() da el mes y año en español, sin pasar por el DatePipe', () => {
    // Mediodía UTC, no medianoche: al borde del día, la conversión a la zona horaria local
    // de donde corra el test podía caer del otro lado y romper el assert.
    crear();
    expect(component.fechaAlta('2026-01-15T12:00:00.000Z')).toMatch(/enero de 2026/i);
  });

  it('si el socio todavía no llegó al construirse, precarga el formulario en cuanto llega', () => {
    // Reproduce el bug real: appUser() puede estar en null en el momento exacto en que se
    // instancia el componente (la ficha se resuelve async al cargar la app). Con una
    // lectura de una sola vez en el constructor, el formulario se quedaba vacío para
    // siempre — con effect() reacciona cuando el signal cambia después.
    appUserSignal.set(null);
    crear();
    expect(component.form.getRawValue()).toEqual({ telefono: '', email: '' });

    appUserSignal.set(fichaBase());
    fixture.detectChanges();

    expect(component.form.getRawValue()).toEqual({
      telefono: '3815551234',
      email: 'ana@test.com',
    });
  });

  describe('alternarEdicion', () => {
    it('activa el modo edición', () => {
      crear();
      expect(component.editando()).toBe(false);
      component.alternarEdicion();
      expect(component.editando()).toBe(true);
    });

    it('al cancelar la edición, descarta cambios sin guardar y vuelve a los datos del socio', () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ telefono: '000' });

      component.alternarEdicion();

      expect(component.editando()).toBe(false);
      expect(component.form.getRawValue().telefono).toBe('3815551234');
    });
  });

  describe('cancelar', () => {
    it('resetea el formulario y sale del modo edición', () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ telefono: '000' });

      component.cancelar(fichaBase());

      expect(component.editando()).toBe(false);
      expect(component.form.getRawValue().telefono).toBe('3815551234');
    });
  });

  describe('guardar', () => {
    it('con el formulario inválido, no llama a UserService', async () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ email: 'no-es-un-correo' });

      await component.guardar();

      expect(actualizarMock).not.toHaveBeenCalled();
      expect(component.form.touched).toBe(true);
    });

    it('si solo cambia el teléfono, actualiza la ficha y no toca el correo', async () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ telefono: '3815559999' });

      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('socio-1', { telefono: '3815559999' });
      expect(cambiarEmailMock).not.toHaveBeenCalled();
      expect(recargarFichaMock).toHaveBeenCalled();
      expect(component.editando()).toBe(false);
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toBe('Listo, guardamos tus datos.');
      expect(component.guardando()).toBe(false);
    });

    it('si cambia el correo, pide la verificación por Auth y avisa que queda pendiente', async () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ email: 'nueva@test.com' });

      await component.guardar();

      expect(actualizarMock).toHaveBeenCalledWith('socio-1', { telefono: '3815551234' });
      expect(cambiarEmailMock).toHaveBeenCalledWith('nueva@test.com');
      expect(alerts.pedido()?.mensaje).toContain('enlace de confirmación');
    });

    it('un correo igual al actual (mismo valor, otras mayúsculas) no dispara el cambio', async () => {
      crear();
      component.alternarEdicion();
      component.form.patchValue({ email: 'ANA@TEST.COM' });

      await component.guardar();

      expect(cambiarEmailMock).not.toHaveBeenCalled();
      expect(alerts.pedido()?.mensaje).toBe('Listo, guardamos tus datos.');
    });

    it('en error, avisa por AlertService y se queda en modo edición', async () => {
      crear();
      component.alternarEdicion();
      actualizarMock.mockRejectedValue(new Error('no se pudo guardar'));

      await component.guardar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('no se pudo guardar');
      expect(component.editando()).toBe(true);
      expect(component.guardando()).toBe(false);
    });

    it('sin socio logueado, no hace nada', async () => {
      appUserSignal.set(null);
      crear();

      await component.guardar();

      expect(actualizarMock).not.toHaveBeenCalled();
    });
  });

  // Caso real reportado: al recrear a mano una cuenta borrada por un typo, se volvió a
  // tipear mal el dominio del correo ("gmail.comc" en vez de "gmail.com") — mismo
  // validador compartido que en alta en caja y en el registro propio.
  describe('validación de teléfono y dominio de correo', () => {
    it('un teléfono con letras o demasiado corto queda inválido', () => {
      crear();
      component.alternarEdicion();
      const telefono = component.form.controls.telefono;

      telefono.setValue('381abcd234');
      telefono.markAsTouched();
      expect(component.telefonoInvalido()).toBe(true);
    });

    it('un dominio casi correcto de un proveedor conocido queda inválido y sugiere la corrección', () => {
      crear();
      component.alternarEdicion();
      const email = component.form.controls.email;

      email.setValue('ana@gmail.comc');
      email.markAsTouched();

      expect(email.hasError('dominioSospechoso')).toBe(true);
      expect(email.errors?.['dominioSospechoso']).toBe('ana@gmail.com');
    });
  });
});
