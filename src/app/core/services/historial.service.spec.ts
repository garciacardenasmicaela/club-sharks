import { TestBed } from '@angular/core/testing';
import { Firestore, getDoc, getDocs } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { HistorialAnual } from '../models/historial.model';
import { HistorialService } from './historial.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  collection: vi.fn((_db, path) => ({ path })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  query: vi.fn((col) => col),
  orderBy: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
}));

vi.mock('@angular/fire/functions', () => ({ Functions: class {}, httpsCallable: vi.fn() }));

const getDocMock = vi.mocked(getDoc);
const getDocsMock = vi.mocked(getDocs);
const httpsCallableMock = vi.mocked(httpsCallable);

function anioBase(overrides: Partial<HistorialAnual> = {}): HistorialAnual {
  return {
    anio: 2025,
    facturacionTotal: 100000,
    facturacionPorMes: [],
    comprasTotales: 10,
    ticketPromedio: 1000,
    puntosOtorgados: 500,
    altasDelAnio: 3,
    cuponesEmitidos: 5,
    cuponesUsados: 2,
    generadoEn: '2026-01-01T00:00:00.000Z',
    esEjemplo: false,
    ...overrides,
  };
}

describe('HistorialService', () => {
  let service: HistorialService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        HistorialService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
      ],
    });
    service = TestBed.inject(HistorialService);
  });

  describe('listarAnios', () => {
    it('devuelve los años archivados', async () => {
      const anios = [anioBase({ anio: 2025 }), anioBase({ anio: 2024 })];
      getDocsMock.mockResolvedValue({ docs: anios.map((a) => ({ data: () => a })) } as never);

      const resultado = await service.listarAnios();

      expect(resultado).toEqual(anios);
    });

    it('sin años archivados, devuelve una lista vacía', async () => {
      getDocsMock.mockResolvedValue({ docs: [] } as never);
      const resultado = await service.listarAnios();
      expect(resultado).toEqual([]);
    });
  });

  describe('obtenerAnio', () => {
    it('devuelve el año si existe', async () => {
      const anio = anioBase();
      getDocMock.mockResolvedValue({ exists: () => true, data: () => anio } as never);

      const resultado = await service.obtenerAnio(2025);

      expect(resultado).toEqual(anio);
    });

    it('devuelve null si no existe', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      const resultado = await service.obtenerAnio(1999);
      expect(resultado).toBeNull();
    });
  });

  describe('sembrarEjemplo', () => {
    it('llama a la Cloud Function sembrarHistorialEjemplo y devuelve el resultado', async () => {
      const anio = anioBase({ esEjemplo: true });
      const fn = vi.fn().mockResolvedValue({ data: anio });
      httpsCallableMock.mockReturnValue(fn as never);

      const resultado = await service.sembrarEjemplo();

      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'sembrarHistorialEjemplo');
      expect(fn).toHaveBeenCalledWith({});
      expect(resultado).toBe(anio);
    });
  });

  describe('recalcular', () => {
    it('llama a la Cloud Function recalcularHistorial con el año pedido', async () => {
      const anio = anioBase();
      const fn = vi.fn().mockResolvedValue({ data: anio });
      httpsCallableMock.mockReturnValue(fn as never);

      const resultado = await service.recalcular(2025);

      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'recalcularHistorial');
      expect(fn).toHaveBeenCalledWith({ anio: 2025 });
      expect(resultado).toBe(anio);
    });
  });
});
