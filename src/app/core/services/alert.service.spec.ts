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

  describe('avisar', () => {
    it('deja un pedido de tipo ok y se resuelve cuando se cierra', async () => {
      const promesa = servicio.avisar('Ojo con esto.');
      expect(servicio.pedido()).toEqual({ tipo: 'ok', mensaje: 'Ojo con esto.' });

      let resuelto = false;
      promesa.then(() => (resuelto = true));
      expect(resuelto).toBe(false);

      servicio.cerrar();
      await promesa;
      expect(resuelto).toBe(true);
    });

    it('si se reemplaza por otro pedido antes de cerrarse, igual se resuelve', async () => {
      const promesa = servicio.avisar('Primero.');
      servicio.ok('Segundo.');
      await promesa;
      expect(servicio.pedido()?.mensaje).toBe('Segundo.');
    });
  });
});
