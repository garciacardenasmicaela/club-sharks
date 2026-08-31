import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';
import { AppUser } from '../models/user.model';
import { NotificationService } from './notification.service';
import { UserService } from './user.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  limit: vi.fn(),
  addDoc: vi.fn(),
  getDocs: vi.fn(),
  writeBatch: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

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
