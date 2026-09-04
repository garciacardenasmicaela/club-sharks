import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser } from '../models/user.model';
import { NotificationService } from './notification.service';
import { UserService } from './user.service';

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

function socio(uid: string, overrides: Partial<AppUser> = {}): AppUser {
  return {
    uid,
    nombre: 'Ana',
    apellido: 'Test',
    dni: uid,
    telefono: '111',
    fechaNacimiento: '1990-01-01',
    email: `${uid}@test.com`,
    role: 'socio',
    tier: 'cobre',
    puntosDisponibles: 0,
    puntosVigentes: 0,
    puntosHistoricos: 0,
    emailVerificado: true,
    ultimaCompra: null,
    creadoEn: '2020-01-01T00:00:00.000Z',
    altaEnCaja: false,
    activo: true,
    ...overrides,
  };
}

describe('NotificationService.audiencia', () => {
  let service: NotificationService;
  let listarMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    listarMock = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        NotificationService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
        { provide: UserService, useValue: { listar: listarMock } },
      ],
    });
    service = TestBed.inject(NotificationService);
  });

  it('con la lista de niveles vacía, incluye a todos los niveles activos y verificados', async () => {
    listarMock.mockResolvedValue([
      socio('cobre', { tier: 'cobre' }),
      socio('elite', { tier: 'elite' }),
    ]);
    const resultado = await service.audiencia([]);
    expect(resultado.map((s) => s.uid)).toEqual(['cobre', 'elite']);
  });

  it('con niveles puntuales, solo incluye esos niveles', async () => {
    listarMock.mockResolvedValue([
      socio('cobre', { tier: 'cobre' }),
      socio('silver', { tier: 'silver' }),
      socio('gold', { tier: 'gold' }),
    ]);
    const resultado = await service.audiencia(['silver', 'gold']);
    expect(resultado.map((s) => s.uid)).toEqual(['silver', 'gold']);
  });

  it('nunca incluye a un socio inactivo, aunque su nivel esté en la lista', async () => {
    listarMock.mockResolvedValue([socio('inactivo', { tier: 'cobre', activo: false })]);
    expect(await service.audiencia([])).toEqual([]);
  });

  it('nunca incluye a un socio sin el correo verificado', async () => {
    listarMock.mockResolvedValue([socio('sin-verificar', { tier: 'cobre', emailVerificado: false })]);
    expect(await service.audiencia([])).toEqual([]);
  });
});

describe('NotificationService.enviar / nuevoIdCampana', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        NotificationService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
        { provide: UserService, useValue: {} },
      ],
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

    expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'enviarCampana');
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
