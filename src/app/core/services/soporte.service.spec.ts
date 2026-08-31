import { TestBed } from '@angular/core/testing';
import { Firestore, getDocs } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { SoporteService } from './soporte.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  query: vi.fn((col) => col),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDocs: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const getDocsMock = vi.mocked(getDocs);
const httpsCallableMock = vi.mocked(httpsCallable);

describe('SoporteService', () => {
  let service: SoporteService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [SoporteService, { provide: Firestore, useValue: {} }, { provide: Functions, useValue: {} }],
    });
    service = TestBed.inject(SoporteService);
  });

  describe('enviar', () => {
    it('manda los datos a la Cloud Function y devuelve el ticketId', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true, ticketId: 'ticket-1' } });
      httpsCallableMock.mockReturnValue(fn as never);

      const resultado = await service.enviar({ asunto: 'Ayuda', cuerpo: 'No puedo entrar' });

      expect(fn).toHaveBeenCalledWith({ asunto: 'Ayuda', cuerpo: 'No puedo entrar' });
      expect(resultado).toEqual({ ticketId: 'ticket-1' });
    });

    it('devuelve ticketId null cuando no hay sesión iniciada (mensaje anónimo)', async () => {
      const fn = vi.fn().mockResolvedValue({ data: { ok: true, ticketId: null } });
      httpsCallableMock.mockReturnValue(fn as never);

      const resultado = await service.enviar({ asunto: 'Ayuda', cuerpo: 'x', nombre: 'Ana', email: 'a@a.com' });
      expect(resultado).toEqual({ ticketId: null });
    });
  });

  describe('misSolicitudes', () => {
    it('mapea cada documento agregándole el id', async () => {
      getDocsMock.mockResolvedValue({
        docs: [
          { id: 'ticket-1', data: () => ({ asunto: 'Ayuda', estado: 'abierto' }) },
          { id: 'ticket-2', data: () => ({ asunto: 'Otra cosa', estado: 'cerrado' }) },
        ],
      } as never);

      const resultado = await service.misSolicitudes('socio-1');

      expect(resultado).toEqual([
        { id: 'ticket-1', asunto: 'Ayuda', estado: 'abierto' },
        { id: 'ticket-2', asunto: 'Otra cosa', estado: 'cerrado' },
      ]);
    });

    it('devuelve una lista vacía si el socio no tiene tickets', async () => {
      getDocsMock.mockResolvedValue({ docs: [] } as never);
      expect(await service.misSolicitudes('socio-1')).toEqual([]);
    });
  });
});
