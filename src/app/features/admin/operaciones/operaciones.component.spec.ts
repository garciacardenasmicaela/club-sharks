import { ComponentFixture, TestBed } from '@angular/core/testing';
import jsQR from 'jsqr';
import { Coupon } from '../../../core/models/coupon.model';
import { AppUser } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { PointsService, ResultadoCompra } from '../../../core/services/points.service';
import { UserService } from '../../../core/services/user.service';
import { PREFIJO_QR_CARNET } from '../../socio/carnet/carnet.component';
import { OperacionesComponent } from './operaciones.component';

// El decodificador real analiza píxeles de un <canvas>; se mockea la librería entera para
// poder simular "se detectó" / "no se detectó" un QR sin depender de su algoritmo.
vi.mock('jsqr', () => ({ default: vi.fn() }));
const jsQRMock = vi.mocked(jsQR);

// jsdom no implementa <video>.play(): sin esto, iniciarEscaneo() revienta apenas
// encuentra el elemento en pantalla.
HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
  return Promise.resolve();
};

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
    puntosDisponibles: 500,
    puntosVigentes: 500,
    puntosHistoricos: 500,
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
    codigo: 'SHARK-89X2',
    uid: 'socio-1',
    socioNombre: 'Ana Test',
    tipo: 'premio',
    rewardId: 'premio-1',
    rewardNombre: 'Gorra de la marca',
    costoPuntos: 2000,
    descuentoPorcentaje: null,
    estado: 'usado',
    creadoEn: '2026-01-01T00:00:00.000Z',
    // Lejos en el futuro a propósito, no una fecha cercana: así el fixture nunca "vence
    // solo" con el correr del calendario real, sin que cada test que lo usa tenga que
    // pisar vencimiento a mano (mismo criterio que ya usa metrics.service.spec.ts).
    vencimiento: '2099-01-01T00:00:00.000Z',
    usadoEn: '2026-01-05T00:00:00.000Z',
    usadoPorUid: 'admin-1',
    ...overrides,
  };
}

function resultadoCompraBase(overrides: Partial<ResultadoCompra> = {}): ResultadoCompra {
  return {
    puntosOtorgados: 500,
    puntosDisponibles: 1000,
    tierAnterior: 'cobre',
    tierNuevo: 'cobre',
    subioDeNivel: false,
    ...overrides,
  };
}

describe('OperacionesComponent', () => {
  let fixture: ComponentFixture<OperacionesComponent>;
  let component: OperacionesComponent;
  let buscarMock: ReturnType<typeof vi.fn>;
  let obtenerMock: ReturnType<typeof vi.fn>;
  let existeDniMock: ReturnType<typeof vi.fn>;
  let altaEnCajaMock: ReturnType<typeof vi.fn>;
  let registrarCompraMock: ReturnType<typeof vi.fn>;
  let quemarMock: ReturnType<typeof vi.fn>;
  let buscarPorCodigoMock: ReturnType<typeof vi.fn>;
  let appUserMock: ReturnType<typeof vi.fn>;
  let alerts: AlertService;
  const operador = socioBase({ uid: 'admin-1', role: 'admin' });

  function crearComponente(): void {
    fixture = TestBed.createComponent(OperacionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    buscarMock = vi.fn().mockResolvedValue([]);
    obtenerMock = vi.fn();
    existeDniMock = vi.fn().mockResolvedValue(false);
    altaEnCajaMock = vi.fn();
    registrarCompraMock = vi.fn();
    quemarMock = vi.fn();
    buscarPorCodigoMock = vi.fn();
    appUserMock = vi.fn().mockReturnValue(operador);

    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { buscar: buscarMock, obtener: obtenerMock, existeDni: existeDniMock } },
        { provide: PointsService, useValue: { registrarCompra: registrarCompraMock } },
        { provide: CouponService, useValue: { quemar: quemarMock, buscarPorCodigo: buscarPorCodigoMock } },
        { provide: AuthService, useValue: { appUser: appUserMock, altaEnCaja: altaEnCajaMock } },
      ],
    });
    crearComponente();
    alerts = TestBed.inject(AlertService);
  });

  it('se crea correctamente, sin ningún socio seleccionado', () => {
    expect(component).toBeTruthy();
    expect(component.socio()).toBeNull();
  });

  describe('invalido', () => {
    it('false mientras el campo no fue tocado', () => {
      expect(component.invalido(component.altaForm, 'dni')).toBe(false);
    });

    it('true una vez tocado si sigue inválido', () => {
      component.altaForm.controls.dni.markAsTouched();
      expect(component.invalido(component.altaForm, 'dni')).toBe(true);
    });
  });

  describe('cálculos client-side', () => {
    it('montoIngresado devuelve 0 sin nada cargado', () => {
      expect(component.montoIngresado()).toBe(0);
    });

    it('montoIngresado refleja el valor del formulario', () => {
      component.compraForm.controls.monto.setValue(5000);
      expect(component.montoIngresado()).toBe(5000);
    });

    it('puntosPreview calcula el 10% del monto como puntos', () => {
      component.compraForm.controls.monto.setValue(5000);
      expect(component.puntosPreview()).toBe(500);
    });

    // A pedido: un monto de 8 cifras o más no se puede cargar. Antes de esto, un typo con
    // un cero de más quedaba silenciosamente sin ningún tope claro para el operador.
    describe('tope de $9.999.999 por compra', () => {
      it('MONTO_MAXIMO es 9.999.999', () => {
        expect(component.MONTO_MAXIMO).toBe(9_999_999);
      });

      it('un monto de 7 cifras (el máximo) es válido', () => {
        component.compraForm.controls.monto.setValue(9_999_999);
        expect(component.compraForm.controls.monto.hasError('max')).toBe(false);
        expect(component.compraForm.valid).toBe(true);
      });

      it('un monto de 8 cifras marca error "max" e invalida el formulario', () => {
        component.compraForm.controls.monto.setValue(10_000_000);
        expect(component.compraForm.controls.monto.hasError('max')).toBe(true);
        expect(component.compraForm.valid).toBe(false);
      });

      it('limitarMonto recorta el valor tipeado al tope, en el input y en el form', () => {
        const input = document.createElement('input');
        input.value = '123456789'; // 9 cifras
        const evento = { target: input } as unknown as Event;

        component.limitarMonto(evento);

        expect(input.value).toBe('9999999');
        expect(component.compraForm.controls.monto.value).toBe(9_999_999);
      });

      it('limitarMonto no toca un valor que ya está dentro del tope', () => {
        component.compraForm.controls.monto.setValue(500_000);
        const input = document.createElement('input');
        input.value = '500000';
        const evento = { target: input } as unknown as Event;

        component.limitarMonto(evento);

        expect(input.value).toBe('500000');
        expect(component.compraForm.controls.monto.value).toBe(500_000);
      });
    });

    it('tierNombre y descuento usan la definición de club-rules', () => {
      const socio = socioBase({ tier: 'gold' });
      expect(component.tierNombre(socio)).toBe('Gold');
      expect(component.descuento(socio)).toBe(5);
    });

    it('descuentoTexto no muestra tope en Cobre/Silver', () => {
      expect(component.descuentoTexto(socioBase({ tier: 'cobre' }))).toBe('5% de descuento');
      expect(component.descuentoTexto(socioBase({ tier: 'silver' }))).toBe('5% de descuento');
    });

    it('descuentoTexto avisa el tope de $500.000 en Gold/Elite', () => {
      expect(component.descuentoTexto(socioBase({ tier: 'gold' }))).toBe('5% de descuento (hasta $500.000)');
      expect(component.descuentoTexto(socioBase({ tier: 'elite' }))).toBe('5% de descuento (hasta $500.000)');
    });

    it('nombreDeTier devuelve el nombre legible del nivel', () => {
      expect(component.nombreDeTier('elite')).toBe('Elite');
    });

    it('detalleCupon describe un cupón de cumpleaños', () => {
      const cupon = cuponBase({ tipo: 'cumpleanos', descuentoPorcentaje: 20, rewardNombre: null, rewardId: null });
      expect(component.detalleCupon(cupon)).toBe('Aplicar 20% OFF por cumpleaños. Entregá el descuento.');
    });

    it('detalleCupon describe un cupón de premio', () => {
      const cupon = cuponBase({ tipo: 'premio', rewardNombre: 'Remera Sharks' });
      expect(component.detalleCupon(cupon)).toBe('Remera Sharks. Entregá el premio.');
    });
  });

  describe('buscar', () => {
    it('con el formulario vacío no llama al servicio', async () => {
      await component.buscar();
      expect(buscarMock).not.toHaveBeenCalled();
      expect(component.busquedaForm.controls.termino.touched).toBe(true);
    });

    it('sin resultados, avisa que no se encontró al socio', async () => {
      component.busquedaForm.setValue({ termino: '30111222' });
      buscarMock.mockResolvedValue([]);

      await component.buscar();

      expect(component.errorBusqueda()).toBe('No encontramos un socio con ese DNI o correo.');
      expect(component.socio()).toBeNull();
    });

    it('con resultados, selecciona al primero y resetea el formulario de compra', async () => {
      component.compraForm.controls.monto.setValue(1000);
      component.busquedaForm.setValue({ termino: 'ana@test.com' });
      buscarMock.mockResolvedValue([socioBase({ uid: 'a' }), socioBase({ uid: 'b' })]);

      await component.buscar();

      expect(component.socio()?.uid).toBe('a');
      expect(component.compraForm.value.monto).toBeNull();
      expect(component.errorBusqueda()).toBe('');
    });

    it('si falla la búsqueda, muestra el error', async () => {
      component.busquedaForm.setValue({ termino: '30111222' });
      buscarMock.mockRejectedValue({ code: 'unavailable' });

      await component.buscar();

      expect(component.errorBusqueda()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(component.buscando()).toBe(false);
    });

    it('mientras hay una búsqueda en curso, ignora un segundo pedido', () => {
      component.busquedaForm.setValue({ termino: '30111222' });
      component.buscar();
      expect(component.buscando()).toBe(true);

      component.buscar();
      expect(buscarMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('registrarCompra', () => {
    beforeEach(() => {
      component.compraForm.controls.monto.setValue(5000);
    });

    /** registrarCompra() pide confirmación con AlertService.confirmar() (ya no
     *  window.confirm()) antes de acreditar — acá simulamos que se confirmó. */
    function registrarCompraConfirmada(): Promise<void> {
      const promesa = component.registrarCompra();
      alerts.confirmarSi();
      return promesa;
    }

    it('sin socio seleccionado, no llama al servicio', async () => {
      await component.registrarCompra();
      expect(registrarCompraMock).not.toHaveBeenCalled();
    });

    it('sin operador logueado, no llama al servicio', async () => {
      component.socio.set(socioBase());
      appUserMock.mockReturnValue(null);

      await component.registrarCompra();

      expect(registrarCompraMock).not.toHaveBeenCalled();
    });

    it('con un socio y monto válidos, registra la compra a nombre del operador, avisa por AlertService y limpia todo el bloque', async () => {
      component.busquedaForm.setValue({ termino: '30111222' });
      component.socio.set(socioBase({ uid: 'socio-9', nombre: 'Ana', apellido: 'Test', puntosDisponibles: 100 }));
      registrarCompraMock.mockResolvedValue(resultadoCompraBase({ puntosOtorgados: 500, puntosDisponibles: 600 }));

      await registrarCompraConfirmada();

      expect(registrarCompraMock).toHaveBeenCalledWith('socio-9', 5000, 'admin-1');
      expect(alerts.pedido()).toEqual({
        tipo: 'ok',
        mensaje: 'Se acreditaron 500 puntos y 500 créditos a Ana Test. Saldo: 600.',
      });
      // Todo el bloque "Cargar compra" vuelve al estado inicial de búsqueda — no solo el
      // monto, para que la próxima compra no parezca que se le va a cargar al mismo socio.
      expect(component.socio()).toBeNull();
      expect(component.busquedaForm.value.termino).toBeFalsy();
      expect(component.compraForm.value.monto).toBeNull();
      expect(obtenerMock).not.toHaveBeenCalled();
    });

    it('si la compra hace subir de nivel, el mensaje lo menciona', async () => {
      component.socio.set(socioBase({ uid: 'socio-9' }));
      registrarCompraMock.mockResolvedValue(
        resultadoCompraBase({ subioDeNivel: true, tierAnterior: 'cobre', tierNuevo: 'silver' }),
      );

      await registrarCompraConfirmada();

      expect(alerts.pedido()?.mensaje).toContain('¡Subió a nivel Silver!');
    });

    it('si falla, avisa por AlertService con sugerencia de contactar soporte, y no toca la ficha en pantalla', async () => {
      const socioActual = socioBase({ uid: 'socio-9' });
      component.socio.set(socioActual);
      registrarCompraMock.mockRejectedValue({ code: 'unavailable' });

      await registrarCompraConfirmada();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toContain('No pudimos conectarnos con el servidor. Probá de nuevo.');
      expect(alerts.pedido()?.sugerencia).toContain('soporte');
      expect(component.socio()).toEqual(socioActual);
      expect(component.registrando()).toBe(false);
    });

    it('mientras se está registrando, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el registro real todavía en vuelo, después de confirmado.
      registrarCompraMock.mockReturnValue(new Promise(() => {}));
      component.socio.set(socioBase({ uid: 'socio-9' }));
      const promesa = component.registrarCompra();
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.registrando()).toBe(true);

      component.registrarCompra();
      expect(registrarCompraMock).toHaveBeenCalledTimes(1);
      void promesa;
    });

    it('pide confirmar el monto antes de acreditar, mencionando el monto, los puntos y los créditos', () => {
      component.socio.set(socioBase({ uid: 'socio-9' }));
      registrarCompraMock.mockResolvedValue(resultadoCompraBase());

      component.registrarCompra();

      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('$5.000');
      expect(alerts.pedido()?.sugerencia).toContain('500 puntos');
      expect(alerts.pedido()?.sugerencia).toContain('500 créditos');
    });

    it('si se cancela la confirmación, no acredita nada ni toca el formulario', async () => {
      component.socio.set(socioBase({ uid: 'socio-9' }));

      const promesa = component.registrarCompra();
      alerts.cerrar();
      await promesa;

      expect(registrarCompraMock).not.toHaveBeenCalled();
      expect(component.compraForm.value.monto).toBe(5000);
    });
  });

  describe('validarCupon', () => {
    /** validarCupon() primero busca el cupón (await buscarPorCodigo) y recién ahí confirma
     *  quemarlo con AlertService.confirmar() — hace falta dejar pasar ese await antes de
     *  confirmar, si no confirmarSi() llega antes de que exista el pedido y se cuelga
     *  esperando un confirmar() que ya nadie va a resolver. */
    async function validarConfirmado(): Promise<void> {
      const promesa = component.validarCupon();
      await Promise.resolve();
      await Promise.resolve();
      alerts.confirmarSi();
      await promesa;
    }

    beforeEach(() => {
      component.cuponForm.setValue({ codigo: 'SHARK-89X2' });
    });

    it('sin operador logueado, no llama al servicio', async () => {
      appUserMock.mockReturnValue(null);
      await component.validarCupon();
      expect(buscarPorCodigoMock).not.toHaveBeenCalled();
    });

    it('busca el cupón por código antes de pedir confirmación', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'disponible' }));

      component.validarCupon();
      await Promise.resolve();

      expect(buscarPorCodigoMock).toHaveBeenCalledWith('SHARK-89X2');
    });

    it('encontrado y disponible, pide confirmación mostrando a quién y qué se le entrega', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'disponible', socioNombre: 'Ana Test' }));

      component.validarCupon();
      await Promise.resolve();
      await Promise.resolve();

      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('Ana Test');
      expect(alerts.pedido()?.sugerencia).toContain('Gorra de la marca');
    });

    it('confirmado, lo quema a nombre del operador, avisa por AlertService con el detalle y resetea el formulario', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'disponible' }));
      quemarMock.mockResolvedValue(cuponBase({ estado: 'usado' }));

      await validarConfirmado();

      expect(quemarMock).toHaveBeenCalledWith('SHARK-89X2', 'admin-1');
      expect(alerts.pedido()).toEqual({
        tipo: 'ok',
        mensaje: 'Cupón válido y marcado como usado. Gorra de la marca. Entregá el premio. — Ana Test.',
      });
      expect(component.cuponForm.value.codigo).toBeFalsy();
    });

    it('si no se confirma, no lo quema', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'disponible' }));

      const promesa = component.validarCupon();
      await Promise.resolve();
      await Promise.resolve();
      alerts.cerrar();
      await promesa;

      expect(quemarMock).not.toHaveBeenCalled();
    });

    it('si el código no existe, avisa sin pedir confirmación', async () => {
      buscarPorCodigoMock.mockResolvedValue(null);

      await component.validarCupon();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('Ese código no existe.');
      expect(quemarMock).not.toHaveBeenCalled();
    });

    it('si el cupón ya fue usado, avisa por AlertService con sugerencia de revisar antes de entregar, sin pedir confirmación', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'usado' }));

      await component.validarCupon();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('Ese cupón ya fue utilizado.');
      expect(alerts.pedido()?.sugerencia).toContain('Mis cupones');
      expect(quemarMock).not.toHaveBeenCalled();
    });

    it('si el cupón está vencido, avisa sin pedir confirmación', async () => {
      buscarPorCodigoMock.mockResolvedValue(
        cuponBase({ estado: 'disponible', vencimiento: '2020-01-01T00:00:00.000Z' }),
      );

      await component.validarCupon();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('Ese cupón está vencido.');
      expect(quemarMock).not.toHaveBeenCalled();
    });

    it('si falla el quemado tras confirmar (ej. otra caja lo quemó primero), avisa por AlertService', async () => {
      buscarPorCodigoMock.mockResolvedValue(cuponBase({ estado: 'disponible' }));
      quemarMock.mockRejectedValue(new Error('Ese cupón ya fue utilizado.'));

      await validarConfirmado();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('Ese cupón ya fue utilizado.');
      expect(alerts.pedido()?.sugerencia).toContain('Mis cupones');
    });

    it('mientras se está validando, ignora un segundo pedido', async () => {
      buscarPorCodigoMock.mockReturnValue(new Promise(() => {}));

      component.validarCupon();
      expect(component.validando()).toBe(true);

      component.validarCupon();
      expect(buscarPorCodigoMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('darDeAlta', () => {
    function completarFormularioValido() {
      component.altaForm.setValue({
        nombre: 'Beto',
        apellido: 'López',
        dni: '28999888',
        telefono: '3815550000',
        fechaNacimiento: '1995-03-20',
        email: 'beto@test.com',
      });
    }

    /** darDeAlta() pide confirmación con AlertService.confirmar() (ya no
     *  window.confirm()) antes de crear la cuenta — acá simulamos que se confirmó. */
    function darDeAltaConfirmada(): Promise<void> {
      const promesa = component.darDeAlta();
      alerts.confirmarSi();
      return promesa;
    }

    it('con el formulario inválido, no consulta el DNI ni da de alta', async () => {
      await component.darDeAlta();
      expect(existeDniMock).not.toHaveBeenCalled();
      expect(altaEnCajaMock).not.toHaveBeenCalled();
    });

    // Caso real reportado: dando de alta a un socio por teléfono, se tipeó "gmail.comc" en
    // vez de "gmail.com" — nada frenaba un dominio mal escrito de un proveedor conocido.
    it('con un teléfono mal escrito o un dominio de correo casi correcto, queda inválido', () => {
      completarFormularioValido();
      component.altaForm.patchValue({ telefono: '381abc1234' });
      expect(component.altaForm.invalid).toBe(true);

      component.altaForm.patchValue({ telefono: '3815550000', email: 'beto@gmail.comc' });
      expect(component.altaForm.controls.email.hasError('dominioSospechoso')).toBe(true);
      expect(component.altaForm.controls.email.errors?.['dominioSospechoso']).toBe('beto@gmail.com');
      expect(component.altaForm.invalid).toBe(true);
    });

    // Corresponde exactamente al chequeo que evita el DNI-squatting que existió como bug
    // real en las reglas de Firestore: acá es el aviso previo al operador, antes de que
    // crearFicha (con la reserva atómica en dniIndex) sea la garantía real.
    it('si el DNI ya está registrado, avisa y no crea la cuenta', async () => {
      completarFormularioValido();
      existeDniMock.mockResolvedValue(true);

      await darDeAltaConfirmada();

      expect(existeDniMock).toHaveBeenCalledWith('28999888');
      expect(alerts.pedido()).toEqual({ tipo: 'error', mensaje: 'Ese DNI ya está registrado en el club.' });
      expect(altaEnCajaMock).not.toHaveBeenCalled();
    });

    it('con datos válidos, da de alta al socio con los datos del formulario', async () => {
      completarFormularioValido();
      altaEnCajaMock.mockResolvedValue(socioBase({ uid: 'nuevo-1', nombre: 'Beto', apellido: 'López', email: 'beto@test.com' }));

      await darDeAltaConfirmada();

      expect(altaEnCajaMock).toHaveBeenCalledWith({
        nombre: 'Beto',
        apellido: 'López',
        dni: '28999888',
        telefono: '3815550000',
        fechaNacimiento: '1995-03-20',
        email: 'beto@test.com',
      });
      expect(alerts.pedido()).toEqual({
        tipo: 'ok',
        mensaje: 'Beto López quedó dado de alta. Le enviamos un correo a beto@test.com para elegir su contraseña.',
      });
      expect(component.altaForm.value.nombre).toBeFalsy();
    });

    // El alta ya no da por sentado que sigue una compra en el momento: puede ser alguien
    // que solo pidió que le crearan la cuenta (por ejemplo, una persona mayor que no se
    // maneja sola con el registro) y se va sin comprar nada todavía.
    it('no deja al socio recién creado seleccionado en "Cargar compra"', async () => {
      completarFormularioValido();
      const nuevaFicha = socioBase({ uid: 'nuevo-1' });
      altaEnCajaMock.mockResolvedValue(nuevaFicha);

      await darDeAltaConfirmada();

      expect(component.socio()).toBeNull();
    });

    it('tampoco toca al socio que ya estuviera seleccionado en "Cargar compra"', async () => {
      const socioPrevio = socioBase({ uid: 'otro-socio' });
      component.socio.set(socioPrevio);
      completarFormularioValido();
      altaEnCajaMock.mockResolvedValue(socioBase({ uid: 'nuevo-1' }));

      await darDeAltaConfirmada();

      expect(component.socio()).toEqual(socioPrevio);
    });

    // Bug real reportado: si el operador tocaba "Buscar" con el campo vacío antes (o
    // buscaba a alguien que no aparecía) y después usaba el alta en caja en vez de la
    // búsqueda, el error de la búsqueda anterior quedaba pegado en pantalla — parecía que
    // el alta había fallado cuando en realidad salió bien.
    it('si había quedado tocado un "Buscar" con el campo vacío, se limpia al completar el alta', async () => {
      // Simula el "Buscar" con el campo vacío: toca el form y deja el campo touched+inválido,
      // que es lo que dispara el <span class="error"> pegado al campo (no errorBusqueda()).
      await component.buscar();
      expect(component.busquedaForm.controls.termino.touched).toBe(true);
      expect(component.busquedaForm.controls.termino.invalid).toBe(true);

      completarFormularioValido();
      altaEnCajaMock.mockResolvedValue(socioBase({ uid: 'nuevo-1' }));

      await darDeAltaConfirmada();

      expect(component.busquedaForm.controls.termino.touched).toBe(false);
    });

    it('si había quedado un "no encontramos un socio" de una búsqueda anterior, se limpia al completar el alta', async () => {
      component.busquedaForm.setValue({ termino: 'nadie@test.com' });
      buscarMock.mockResolvedValue([]);
      await component.buscar();
      expect(component.errorBusqueda()).toContain('No encontramos');

      completarFormularioValido();
      altaEnCajaMock.mockResolvedValue(socioBase({ uid: 'nuevo-1' }));

      await darDeAltaConfirmada();

      expect(component.errorBusqueda()).toBe('');
      expect(component.socio()).toBeNull();
    });

    it('si falla el alta, avisa por AlertService con sugerencia de contactar soporte', async () => {
      completarFormularioValido();
      altaEnCajaMock.mockRejectedValue({ code: 'email-already-in-use' });

      await darDeAltaConfirmada();

      expect(alerts.pedido()?.tipo).toBe('error');
      expect(alerts.pedido()?.mensaje).toBe('Ocurrió un error inesperado. Probá de nuevo.');
      expect(alerts.pedido()?.sugerencia).toContain('soporte');
      expect(component.dandoAlta()).toBe(false);
    });

    it('mientras se está dando de alta, ignora un segundo pedido', async () => {
      // Nunca resuelve: simula el alta real todavía en vuelo, después de confirmada.
      altaEnCajaMock.mockReturnValue(new Promise(() => {}));
      completarFormularioValido();
      const promesa = component.darDeAlta();
      alerts.confirmarSi();
      await Promise.resolve();
      await Promise.resolve();

      expect(component.dandoAlta()).toBe(true);

      component.darDeAlta();
      expect(existeDniMock).toHaveBeenCalledTimes(1);
      void promesa;
    });

    it('pide confirmar los datos antes de dar de alta', () => {
      completarFormularioValido();
      altaEnCajaMock.mockResolvedValue(socioBase({ uid: 'nuevo-1' }));

      component.darDeAlta();

      expect(alerts.pedido()?.tipo).toBe('confirmar');
      expect(alerts.pedido()?.mensaje).toContain('correctos');
    });

    it('si se cancela la confirmación, no consulta el DNI ni da de alta, y no toca el formulario', async () => {
      completarFormularioValido();

      const promesa = component.darDeAlta();
      alerts.cerrar();
      await promesa;

      expect(existeDniMock).not.toHaveBeenCalled();
      expect(altaEnCajaMock).not.toHaveBeenCalled();
      expect(component.altaForm.value.nombre).toBe('Beto');
    });
  });

  describe('escaneo de carnet', () => {
    let stopTrack: ReturnType<typeof vi.fn>;
    let getUserMediaMock: ReturnType<typeof vi.fn>;
    let rafMock: ReturnType<typeof vi.fn>;
    let rafCallback: FrameRequestCallback | null;

    beforeEach(() => {
      stopTrack = vi.fn();
      const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
      getUserMediaMock = vi.fn().mockResolvedValue(stream);
      Object.defineProperty(navigator, 'mediaDevices', {
        value: { getUserMedia: getUserMediaMock },
        configurable: true,
      });

      rafCallback = null;
      rafMock = vi.fn((cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      });
      vi.stubGlobal('requestAnimationFrame', rafMock);
      vi.stubGlobal('cancelAnimationFrame', vi.fn());
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('si no se puede acceder a la cámara, muestra el error y no arranca el escaneo', async () => {
      getUserMediaMock.mockRejectedValue(new Error('denegado'));

      await component.iniciarEscaneo();

      expect(component.errorEscaneo()).toBe('No se pudo acceder a la cámara. Revisá los permisos del navegador.');
      expect(component.escaneando()).toBe(false);
    });

    // Bug real: sin try/catch alrededor de video.play(), un rechazo (rarísimo con
    // muted, pero pasa en algunos navegadores con políticas de autoplay estrictas)
    // dejaba escaneando() trabado en true — la cámara prendida, "Cancelar" a la vista,
    // pero sin leer nunca un cuadro ni avisar qué pasó.
    it('si falla video.play(), avisa, corta la cámara y no queda con el escaneo trabado', async () => {
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('NotAllowedError'));

      const promesa = component.iniciarEscaneo();
      await Promise.resolve();
      fixture.detectChanges();
      await promesa;

      expect(component.errorEscaneo()).toBe('No se pudo iniciar la cámara. Probá de nuevo o escribí el DNI a mano.');
      expect(component.escaneando()).toBe(false);
      expect(stopTrack).toHaveBeenCalled();
    });

    /** Deja el <video> renderido en pantalla y el bucle de lectura listo para simular un cuadro. */
    async function iniciarConVideoRenderizado(): Promise<HTMLVideoElement> {
      const ctx = {
        drawImage: vi.fn(),
        getImageData: vi.fn().mockReturnValue({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
      };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        ctx as unknown as CanvasRenderingContext2D,
      );

      const promesa = component.iniciarEscaneo();
      await Promise.resolve();
      fixture.detectChanges(); // recién ahora aparece el <video #video> en el DOM
      await promesa;

      const video = fixture.nativeElement.querySelector('video') as HTMLVideoElement;
      Object.defineProperty(video, 'readyState', { value: 4, configurable: true });
      return video;
    }

    it('un carnet válido detiene el escaneo y busca al socio por el uid del QR', async () => {
      await iniciarConVideoRenderizado();
      jsQRMock.mockReturnValue({ data: `${PREFIJO_QR_CARNET}socio-42` } as never);
      obtenerMock.mockResolvedValue(socioBase({ uid: 'socio-42' }));

      expect(rafCallback).not.toBeNull();
      rafCallback!(0);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(obtenerMock).toHaveBeenCalledWith('socio-42');
      expect(component.socio()?.uid).toBe('socio-42');
      expect(component.escaneando()).toBe(false);
      expect(stopTrack).toHaveBeenCalled();
    });

    it('un QR sin el prefijo del carnet sigue escaneando el siguiente cuadro', async () => {
      await iniciarConVideoRenderizado();
      jsQRMock.mockReturnValue(null);

      rafCallback!(0);

      expect(component.socio()).toBeNull();
      expect(obtenerMock).not.toHaveBeenCalled();
      expect(component.escaneando()).toBe(true);
      // leerCuadro() se volvió a agendar a sí mismo para el próximo cuadro.
      expect(rafCallback).not.toBeNull();
      expect(stopTrack).not.toHaveBeenCalled();
    });

    it('si el uid del carnet no corresponde a ningún socio, avisa por el canal de escaneo', async () => {
      await iniciarConVideoRenderizado();
      jsQRMock.mockReturnValue({ data: `${PREFIJO_QR_CARNET}fantasma` } as never);
      obtenerMock.mockResolvedValue(null);

      rafCallback!(0);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(component.errorEscaneo()).toBe('El carnet no corresponde a ningún socio registrado.');
      expect(component.socio()).toBeNull();
    });

    it('si falla la búsqueda tras el escaneo, muestra el error', async () => {
      await iniciarConVideoRenderizado();
      jsQRMock.mockReturnValue({ data: `${PREFIJO_QR_CARNET}socio-42` } as never);
      obtenerMock.mockRejectedValue({ code: 'unavailable' });

      rafCallback!(0);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(component.errorBusqueda()).toBe('No pudimos conectarnos con el servidor. Probá de nuevo.');
    });

    it('sin contexto de canvas disponible, corta el escaneo', async () => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

      const promesa = component.iniciarEscaneo();
      await Promise.resolve();
      fixture.detectChanges();
      await promesa;

      expect(component.escaneando()).toBe(false);
      expect(stopTrack).toHaveBeenCalled();
    });

    it('detenerEscaneo corta la transmisión de la cámara y cancela el cuadro pendiente', async () => {
      await iniciarConVideoRenderizado();

      component.detenerEscaneo();

      expect(stopTrack).toHaveBeenCalled();
      expect(component.escaneando()).toBe(false);
    });

    it('ngOnDestroy corta la cámara si el operador se va con el escaneo abierto', async () => {
      await iniciarConVideoRenderizado();

      component.ngOnDestroy();

      expect(stopTrack).toHaveBeenCalled();
    });
  });
});
