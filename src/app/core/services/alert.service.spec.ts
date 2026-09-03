import { TestBed } from '@angular/core/testing';
import { AlertService } from './alert.service';

describe('AlertService', () => {
  let servicio: AlertService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(AlertService);
  });

  it('arranca sin ningún pedido pendiente', () => {
    expect(servicio.pedido()).toBeNull();
  });

  it('ok() deja un pedido de tipo ok con el mensaje', () => {
    servicio.ok('Compra registrada.');
    expect(servicio.pedido()).toEqual({ tipo: 'ok', mensaje: 'Compra registrada.' });
  });

  it('ok() acepta una sugerencia opcional', () => {
    servicio.ok('Canje confirmado.', 'También podés verlo en Mis cupones.');
    expect(servicio.pedido()).toEqual({
      tipo: 'ok',
      mensaje: 'Canje confirmado.',
      sugerencia: 'También podés verlo en Mis cupones.',
    });
  });

  it('error() deja un pedido de tipo error, con sugerencia si se pasa', () => {
    servicio.error('No se pudo acreditar.', 'Ajustá los puntos a mano mientras tanto.');
    expect(servicio.pedido()).toEqual({
      tipo: 'error',
      mensaje: 'No se pudo acreditar.',
      sugerencia: 'Ajustá los puntos a mano mientras tanto.',
    });
  });

  it('cerrar() vuelve a dejar el pedido en null', () => {
    servicio.ok('Listo.');
    servicio.cerrar();
    expect(servicio.pedido()).toBeNull();
  });

  it('un pedido nuevo reemplaza al anterior', () => {
    servicio.ok('Primero.');
    servicio.error('Segundo.');
    expect(servicio.pedido()?.mensaje).toBe('Segundo.');
  });
});
