import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TIERS } from '../../../core/config/club-rules';
import { SettingsService } from '../../../core/services/settings.service';
import { DashboardAdminComponent } from './dashboard.component';

describe('DashboardAdminComponent', () => {
  let fixture: ComponentFixture<DashboardAdminComponent>;
  let component: DashboardAdminComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardAdminComponent],
      providers: [
        provideRouter([]),
        // DashboardViewComponent (hijo real, no mockeado) inyecta esto para el lema del día.
        {
          provide: SettingsService,
          useValue: {
            cargar: vi.fn().mockResolvedValue({ lema: '', puntosCumpleanos: 1000, actualizadoEn: '' }),
            lemaVisible: vi.fn().mockReturnValue('Bienvenido al Club Sharks. Cada compra suma.'),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(DashboardAdminComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('se crea correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('arranca mostrando el nivel silver', () => {
    expect(component.tierElegido()).toBe('silver');
    expect(component.socioEjemplo().tier).toBe('silver');
  });

  it('elegir otro nivel actualiza el socio de ejemplo mostrado', () => {
    const botones: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll(
      '.selector-nivel button',
    );
    const indiceElite = TIERS.findIndex((t) => t.id === 'elite');

    botones[indiceElite].click();
    fixture.detectChanges();

    expect(component.tierElegido()).toBe('elite');
    expect(component.socioEjemplo().tier).toBe('elite');
  });

  it('el botón del nivel elegido no tiene la clase ghost, los demás sí', () => {
    const botones: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll(
      '.selector-nivel button',
    );
    const indiceSilver = TIERS.findIndex((t) => t.id === 'silver');

    botones.forEach((boton, i) => {
      expect(boton.classList.contains('ghost')).toBe(i !== indiceSilver);
    });
  });

  it('para un nivel con siguiente, los puntos de ejemplo quedan a mitad de camino hacia él', () => {
    component.tierElegido.set('cobre');
    fixture.detectChanges();
    // cobre: 0 requeridos, silver: 50.000 requeridos -> mitad de camino = 25.000
    expect(component.socioEjemplo().puntosVigentes).toBe(25_000);
  });

  it('para el nivel tope (sin siguiente), suma un extra fijo por encima de lo requerido', () => {
    component.tierElegido.set('elite');
    fixture.detectChanges();
    const elite = TIERS.find((t) => t.id === 'elite')!;
    expect(component.socioEjemplo().puntosVigentes).toBe(elite.puntosRequeridos + 20_000);
  });

  it('los puntos históricos siempre superan a los vigentes', () => {
    const socio = component.socioEjemplo();
    expect(socio.puntosHistoricos).toBeGreaterThan(socio.puntosVigentes);
  });

  it('renderiza un botón por cada nivel del club', () => {
    const botones = fixture.nativeElement.querySelectorAll('.selector-nivel button');
    expect(botones.length).toBe(TIERS.length);
  });
});
