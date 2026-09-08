import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { NotificationService } from './notification.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  // Dos formas de llamarlo acá: doc(firestore, 'coleccion', 'id') para leer/escribir un
  // documento puntual, y doc(colRef) —un solo argumento, la colección— para que Firestore
  // arme un id nuevo del lado del cliente sin escribir nada todavía (nuevoIdCampana()).
  doc: vi.fn((...args: unknown[]) => {
    if (args.length === 1) return { path: 'auto', id: 'auto-id' };
    const [, ...segments] = args;
    return { path: segments.join('/'), id: segments[segments.length - 1] };
  }),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  limit: vi.fn(),
  addDoc: vi.fn(),
  getDocs: vi.fn(),
  writeBatch: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const httpsCallableMock = vi.mocked(httpsCallable);

describe('NotificationService.enviar / nuevoIdCampana', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [NotificationService, { provide: Firestore, useValue: {} }, { provide: Functions, useValue: {} }],
    });
    service = TestBed.inject(NotificationService);
  });

  it('nuevoIdCampana arma un id sin escribir nada (doc() de un solo argumento)', () => {
    expect(service.nuevoIdCampana()).toBe('auto-id');
  });

  it('enviar manda el campanaId a la Cloud Function cuando se le pasa uno (reintento)', async () => {
    const fn = vi.fn().mockResolvedValue({ data: { campanaId: 'id-1', destinatarios: 8 } });
    httpsCallableMock.mockReturnValue(fn as never);

    const resultado = await service.enviar(
      { asunto: 'Asunto', cuerpo: 'Cuerpo', tiersDestino: [] },
      'id-1',
    );

    expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'enviarCampana', { timeout: 1_800_000 });
    expect(fn).toHaveBeenCalledWith({ asunto: 'Asunto', cuerpo: 'Cuerpo', tiersDestino: [], campanaId: 'id-1' });
    expect(resultado).toEqual({ campanaId: 'id-1', destinatarios: 8 });
  });

  it('enviar funciona sin campanaId (primer intento sin id propio)', async () => {
    const fn = vi.fn().mockResolvedValue({ data: { campanaId: 'nueva', destinatarios: 3 } });
    httpsCallableMock.mockReturnValue(fn as never);

    await service.enviar({ asunto: 'Asunto', cuerpo: 'Cuerpo', tiersDestino: [] });

    expect(fn).toHaveBeenCalledWith({ asunto: 'Asunto', cuerpo: 'Cuerpo', tiersDestino: [], campanaId: undefined });
  });
});
