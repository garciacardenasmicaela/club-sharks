import { TestBed } from '@angular/core/testing';
import { AccessDialogService } from './access-dialog.service';

describe('AccessDialogService', () => {
  let service: AccessDialogService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AccessDialogService] });
    service = TestBed.inject(AccessDialogService);
  });

  it('arranca sin ningún pedido pendiente', () => {
    expect(service.pedido()).toBeNull();
  });

  it('abrir() guarda la pestaña y el volverA pedidos', () => {
    service.abrir('signup', '/socio/premios');
    expect(service.pedido()).toEqual({ tab: 'signup', volverA: '/socio/premios' });
  });

  it('abrir() sin argumentos usa login y ningún volverA', () => {
    service.abrir();
    expect(service.pedido()).toEqual({ tab: 'login', volverA: null });
  });

  it('consumir() limpia el pedido', () => {
    service.abrir('login', '/admin/socios');
    service.consumir();
    expect(service.pedido()).toBeNull();
  });
});
