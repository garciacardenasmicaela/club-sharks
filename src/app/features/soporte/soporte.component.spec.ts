import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AlertService } from '../../core/services/alert.service';
import { AuthService } from '../../core/services/auth.service';
import { SoporteService } from '../../core/services/soporte.service';
import { SoporteComponent } from './soporte.component';

describe('SoporteComponent', () => {
  let fixture: ComponentFixture<SoporteComponent>;
  let component: SoporteComponent;
  let estaLogueado: ReturnType<typeof vi.fn>;
  let enviarMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;

  function crear() {
    fixture = TestBed.createComponent(SoporteComponent);
    component = fixture.componentInstance;
    alerts = TestBed.inject(AlertService);
    fixture.detectChanges();
  }

  beforeEach(() => {
    estaLogueado = vi.fn().mockReturnValue(false);
    enviarMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [SoporteComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { estaLogueado } },
        { provide: SoporteService, useValue: { enviar: enviarMock } },
      ],
    });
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

  describe('sin sesión iniciada', () => {
    beforeEach(() => crear());

    it('pide nombre y correo además de asunto y cuerpo', () => {
      expect(component.form.contains('nombre')).toBe(true);
      expect(component.form.contains('email')).toBe(true);
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Tu nombre');
      expect(texto).toContain('Tu correo');
    });

    it('sin correo cargado, marca el campo email como requerido y no envía', async () => {
      component.form.setValue({ nombre: 'Ana', email: '', asunto: 'Ayuda', cuerpo: 'No puedo entrar' });

      await component.enviar();

      expect(component.form.get('email')?.hasError('required')).toBe(true);
      expect(enviarMock).not.toHaveBeenCalled();
    });

    it('con el formulario completo, manda nombre y email a SoporteService', async () => {
      enviarMock.mockResolvedValue({ ticketId: null });
      component.form.setValue({
        nombre: 'Ana',
        email: 'ana@test.com',
        asunto: 'No me llegó el código',
        cuerpo: 'Probé varias veces y nada.',
      });

      await component.enviar();

      expect(enviarMock).toHaveBeenCalledWith({
        asunto: 'No me llegó el código',
        cuerpo: 'Probé varias veces y nada.',
        nombre: 'Ana',
        email: 'ana@test.com',
      });
      expect(component.enviado()).toBe(true);
      expect(component.correoEnviado()).toBe('ana@test.com');
    });

    it('un correo con formato inválido deja el campo email inválido', () => {
      const email = component.form.get('email');
      email?.markAsTouched();
      email?.setValue('no-es-un-correo');
      expect(component.invalido('email')).toBe(true);
    });
  });

  describe('con sesión iniciada', () => {
    beforeEach(() => {
      estaLogueado.mockReturnValue(true);
      crear();
    });

    it('no muestra los campos de nombre y correo', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).not.toContain('Tu nombre');
      expect(texto).not.toContain('Tu correo');
    });

    it('envía sin nombre ni email, aunque el formulario no los tenga cargados', async () => {
      enviarMock.mockResolvedValue({ ticketId: 'ticket-1' });
      component.form.patchValue({ asunto: 'Problema con mi cuenta', cuerpo: 'Detalle del problema.' });

      await component.enviar();

      expect(enviarMock).toHaveBeenCalledWith({
        asunto: 'Problema con mi cuenta',
        cuerpo: 'Detalle del problema.',
      });
      expect(component.enviado()).toBe(true);
    });

    it('muestra "tu correo" en el mensaje de éxito, no un correo puntual', async () => {
      enviarMock.mockResolvedValue({ ticketId: 'ticket-1' });
      component.form.patchValue({ asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje.' });

      await component.enviar();
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('tu correo');
    });
  });

  describe('validación', () => {
    it('sin asunto ni cuerpo, no envía y marca los campos como tocados', async () => {
      estaLogueado.mockReturnValue(true);
      crear();

      await component.enviar();

      expect(enviarMock).not.toHaveBeenCalled();
      expect(component.form.get('asunto')?.touched).toBe(true);
      expect(component.form.get('cuerpo')?.touched).toBe(true);
    });

    it('invalido() es false si el campo no fue tocado, aunque esté vacío', () => {
      estaLogueado.mockReturnValue(true);
      crear();
      expect(component.invalido('asunto')).toBe(false);
    });

    it('no vuelve a enviar mientras ya hay un envío en curso', async () => {
      estaLogueado.mockReturnValue(true);
      crear();
      component.form.patchValue({ asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje.' });
      let resolver!: (value: { ticketId: string | null }) => void;
      enviarMock.mockReturnValue(new Promise((resolve) => (resolver = resolve)));

      const primerEnvio = component.enviar();
      await component.enviar();
      expect(enviarMock).toHaveBeenCalledTimes(1);

      resolver({ ticketId: null });
      await primerEnvio;
    });
  });

  describe('errores', () => {
    it('si SoporteService rechaza, avisa por AlertService y no marca enviado', async () => {
      estaLogueado.mockReturnValue(true);
      crear();
      component.form.patchValue({ asunto: 'Asunto', cuerpo: 'Cuerpo del mensaje.' });
      enviarMock.mockRejectedValue({ code: 'unavailable' });

      await component.enviar();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.enviado()).toBe(false);
      expect(component.enviando()).toBe(false);
    });
  });
});
