import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppUser } from '../../../core/models/user.model';
import { SoporteTicket } from '../../../core/models/soporte-ticket.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { SoporteService } from '../../../core/services/soporte.service';
import { SoportePortalComponent } from './soporte-portal.component';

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

function ticketBase(overrides: Partial<SoporteTicket> = {}): SoporteTicket {
  return {
    id: 'ticket-1',
    uid: 'socio-1',
    nombre: 'Ana Test',
    email: 'ana@test.com',
    tipo: 'Acceso a mi cuenta',
    asunto: 'No puedo entrar',
    sucursal: null,
    dispositivo: null,
    detalle: 'No me deja iniciar sesión desde el celular.',
    estado: 'abierto',
    creadoEn: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('SoportePortalComponent', () => {
  let fixture: ComponentFixture<SoportePortalComponent>;
  let component: SoportePortalComponent;
  let misSolicitudesMock: ReturnType<typeof vi.fn>;
  let enviarMock: ReturnType<typeof vi.fn>;
  let appUserSignal: ReturnType<typeof signal<AppUser | null>>;
  let alerts: AlertService;

  function crear() {
    fixture = TestBed.createComponent(SoportePortalComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  function completarFormularioValido() {
    component.form.setValue({
      tipo: 'Acceso a mi cuenta',
      asunto: 'No puedo entrar',
      dispositivo: 'iPhone',
      sucursal: '',
      detalle: 'No me deja iniciar sesión desde el celular.',
    });
  }

  beforeEach(() => {
    misSolicitudesMock = vi.fn().mockResolvedValue([]);
    enviarMock = vi.fn().mockResolvedValue({ ticketId: 'ticket-1' });
    appUserSignal = signal<AppUser | null>(fichaBase());

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { appUser: appUserSignal, esAdmin: () => appUserSignal()?.role === 'admin' } },
        { provide: SoporteService, useValue: { misSolicitudes: misSolicitudesMock, enviar: enviarMock } },
      ],
    });
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  // Este mismo componente se monta también en /admin/soporte (app.routes.ts) — la "Cuenta
  // asociada" no puede seguir mostrando el nivel del club (cobre/silver/...) para un
  // admin, que no tiene ninguno.
  describe('"Cuenta asociada": copy consciente del rol', () => {
    it('para un socio, muestra su nivel', () => {
      crear();
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Ana · cobre');
    });

    it('para un admin, muestra "Administrador" en vez de un nivel', () => {
      appUserSignal.set(fichaBase({ role: 'admin', nombre: 'QA' }));
      crear();
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('QA · Administrador');
      expect(texto).not.toContain('QA · cobre');
    });
  });

  it('sin sesión, no consulta el historial y deja de cargar', async () => {
    appUserSignal.set(null);
    crear();
    await fixture.whenStable();

    expect(misSolicitudesMock).not.toHaveBeenCalled();
    expect(component.cargando()).toBe(false);
    expect(component.solicitudes()).toEqual([]);
  });

  it('con sesión, carga el historial de solicitudes del socio', async () => {
    misSolicitudesMock.mockResolvedValue([ticketBase()]);
    crear();
    await fixture.whenStable();

    expect(misSolicitudesMock).toHaveBeenCalledWith('socio-1');
    expect(component.cargando()).toBe(false);
    expect(component.solicitudes().length).toBe(1);
  });

  it('si falla el historial, no rompe la pantalla ni deja un error visible', async () => {
    misSolicitudesMock.mockRejectedValue(new Error('no se pudo leer'));
    crear();
    await fixture.whenStable();

    expect(component.cargando()).toBe(false);
    expect(component.solicitudes()).toEqual([]);
    expect(alerts.pedido()).toBeNull();
  });

  describe('enviar', () => {
    // Bug real: [formGroup]="form" vivía en un <div> adentro del <form> en vez de en el
    // propio <form>, junto con (ngSubmit). FormGroupDirective (la que expone ngSubmit) solo
    // se activa en el elemento donde está [formGroup] — sin él en el <form>, (ngSubmit) no
    // se conecta a nada, y el navegador hacía el submit nativo (recarga completa de la
    // página, GET a la misma URL) en vez de llamar a enviar(). component.enviar() directo
    // (como el resto de los tests de este describe) no detecta esto — hace falta disparar
    // un submit real sobre el <form> del DOM.
    it('un submit real del <form> (no solo llamar a component.enviar()) dispara enviar() y cancela el envío nativo', async () => {
      crear();
      await fixture.whenStable();
      completarFormularioValido();
      fixture.detectChanges();

      const form: HTMLFormElement = fixture.nativeElement.querySelector('form.client-support-form');
      const evento = new Event('submit', { bubbles: true, cancelable: true });
      form.dispatchEvent(evento);
      await fixture.whenStable();

      expect(evento.defaultPrevented).toBe(true);
      expect(enviarMock).toHaveBeenCalled();
    });

    it('con el formulario inválido, no llama al servicio', async () => {
      crear();
      await fixture.whenStable();

      await component.enviar();

      expect(enviarMock).not.toHaveBeenCalled();
      expect(component.form.touched).toBe(true);
    });

    it('un detalle demasiado corto deja el formulario inválido', () => {
      crear();
      component.form.controls.detalle.setValue('muy corto');
      expect(component.form.controls.detalle.hasError('minlength')).toBe(true);
    });

    it('en éxito, envía la solicitud, avisa, resetea el formulario y recarga el historial', async () => {
      crear();
      await fixture.whenStable();
      completarFormularioValido();
      misSolicitudesMock.mockClear();

      await component.enviar();

      expect(enviarMock).toHaveBeenCalledWith({
        asunto: 'No puedo entrar',
        cuerpo: 'No me deja iniciar sesión desde el celular.',
        tipo: 'Acceso a mi cuenta',
        sucursal: '',
        dispositivo: 'iPhone',
      });
      expect(alerts.pedido()?.tipo).toBe('ok');
      expect(alerts.pedido()?.mensaje).toContain('recibimos tu solicitud');
      expect(component.form.getRawValue().asunto).toBe('');
      expect(misSolicitudesMock).toHaveBeenCalledTimes(1);
      expect(component.enviando()).toBe(false);
    });

    it('en error, avisa por AlertService y no resetea el formulario', async () => {
      crear();
      await fixture.whenStable();
      completarFormularioValido();
      enviarMock.mockRejectedValue(new Error('no se pudo enviar'));

      await component.enviar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('no se pudo enviar');
      expect(component.form.getRawValue().asunto).toBe('No puedo entrar');
      expect(component.enviando()).toBe(false);
    });
  });
});
