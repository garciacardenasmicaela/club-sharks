import { TestBed } from '@angular/core/testing';
import { Firestore, getDoc, setDoc } from '@angular/fire/firestore';
import { LEMA_POR_DEFECTO } from '../models/settings.model';
import { SettingsService } from './settings.service';

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class {},
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
}));

const getDocMock = vi.mocked(getDoc);
const setDocMock = vi.mocked(setDoc);

describe('SettingsService', () => {
  let service: SettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [SettingsService, { provide: Firestore, useValue: {} }],
    });
    service = TestBed.inject(SettingsService);
  });

  describe('lemaVisible', () => {
    it('cae al lema predeterminado si el club no cargó ninguno todavía', () => {
      expect(service.lemaVisible()).toBe(LEMA_POR_DEFECTO);
    });

    it('cae al predeterminado si el admin guardó el lema vacío o solo espacios', async () => {
      getDocMock.mockResolvedValue({
        exists: () => true,
        data: () => ({ lema: '   ', puntosCumpleanos: 1000, actualizadoEn: '2026-01-01' }),
      } as never);
      await service.cargar();
      expect(service.lemaVisible()).toBe(LEMA_POR_DEFECTO);
    });

    it('muestra el lema propio del club una vez cargado', async () => {
      getDocMock.mockResolvedValue({
        exists: () => true,
        data: () => ({ lema: 'Sumá puntos, subí de nivel', puntosCumpleanos: 1000, actualizadoEn: '2026-01-01' }),
      } as never);
      await service.cargar();
      expect(service.lemaVisible()).toBe('Sumá puntos, subí de nivel');
    });
  });

  describe('cargar', () => {
    it('usa los valores por defecto si todavía no existe el documento de configuración', async () => {
      getDocMock.mockResolvedValue({ exists: () => false } as never);
      const settings = await service.cargar();
      expect(settings.puntosCumpleanos).toBe(1000);
    });
  });

  describe('guardar', () => {
    it('combina el patch con lo que ya había, y actualiza la fecha', async () => {
      getDocMock.mockResolvedValue({
        exists: () => true,
        data: () => ({ lema: 'Viejo lema', puntosCumpleanos: 1000, actualizadoEn: '2020-01-01' }),
      } as never);
      await service.cargar();
      setDocMock.mockResolvedValue(undefined);

      await service.guardar({ puntosCumpleanos: 2000 });

      expect(setDocMock).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lema: 'Viejo lema', puntosCumpleanos: 2000 }),
        { merge: true },
      );
      expect(service.settings().puntosCumpleanos).toBe(2000);
      expect(service.settings().actualizadoEn).not.toBe('2020-01-01');
    });
  });
});
