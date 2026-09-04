import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ScrollService } from '../../core/services/scroll.service';
import { AccessDialogService } from '../auth/access-dialog/access-dialog.service';
import { HomeComponent } from './home.component';

// jsdom no implementa matchMedia. Se lo pisa devolviendo "no reduced motion" preferido para
// evitar que configurarAnimaciones() (GSAP/Lenis, disparado por afterNextRender en el
// constructor) reviente al leer prefers-reduced-motion — la lógica de animación no es lo
// que estos tests cubren, así que directamente se la desactiva.
function stubMatchMedia() {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
}

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let component: HomeComponent;
  let estaLogueado: ReturnType<typeof vi.fn>;
  let esAdmin: ReturnType<typeof vi.fn>;
  let abrirMock: ReturnType<typeof vi.fn>;
  let scrollToIdMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function boton(texto: string): HTMLButtonElement | undefined {
    const botones: HTMLButtonElement[] = fixture.nativeElement.querySelectorAll('button');
    return Array.from(botones).find((b) => b.textContent?.includes(texto));
  }

  function enlace(texto: string): HTMLAnchorElement | undefined {
    const enlaces: HTMLAnchorElement[] = fixture.nativeElement.querySelectorAll('a');
    return Array.from(enlaces).find((a) => a.textContent?.includes(texto));
  }

  beforeEach(() => {
    stubMatchMedia();
    estaLogueado = vi.fn().mockReturnValue(false);
    esAdmin = vi.fn().mockReturnValue(false);
    abrirMock = vi.fn();
    scrollToIdMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { estaLogueado, esAdmin } },
        { provide: AccessDialogService, useValue: { abrir: abrirMock } },
        { provide: ScrollService, useValue: { scrollToId: scrollToIdMock, registrar: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    document.body.classList.remove('tema-landing', 'menu-open');
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  describe('sin sesión iniciada', () => {
    beforeEach(() => crear());

    it('muestra los botones de acceso en el header, no el link "Mi panel"', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Ingresar');
      expect(texto).toContain('Ser parte');
      expect(texto).not.toContain('Mi panel');
    });

    it('clickear "Ingresar" del header abre el modal en la pestaña login', () => {
      boton('Ingresar')?.click();
      expect(abrirMock).toHaveBeenCalledWith('login');
    });

    it('clickear "Ser parte" del header abre el modal en la pestaña signup', () => {
      boton('Ser parte')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Quiero ser parte" del hero abre el modal en la pestaña signup', () => {
      boton('Quiero ser parte')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Crear mi cuenta" de la sección comunidad abre el modal en signup', () => {
      boton('Crear mi cuenta')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Descubrir beneficios" abre el modal en signup', () => {
      boton('Descubrir beneficios')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Explorar alianzas" abre el modal en signup', () => {
      boton('Explorar alianzas')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Ingresar a Club Sharks" del menú móvil abre el modal en login', () => {
      boton('Ingresar a Club Sharks')?.click();
      expect(abrirMock).toHaveBeenCalledWith('login');
    });
  });

  describe('con sesión iniciada', () => {
    beforeEach(() => {
      estaLogueado.mockReturnValue(true);
      crear();
    });

    it('muestra "Mi panel" en vez de los botones de acceso', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Mi panel');
      expect(texto).not.toContain('Ser parte');
    });

    it('no muestra el botón "Crear mi cuenta" de la sección comunidad', () => {
      expect(boton('Crear mi cuenta')).toBeUndefined();
    });
  });

  describe('panelDe', () => {
    it('devuelve /socio para un socio sin rol admin', () => {
      esAdmin.mockReturnValue(false);
      crear();
      expect(component.panelDe()).toBe('/socio');
    });

    it('devuelve /admin para un admin', () => {
      esAdmin.mockReturnValue(true);
      crear();
      expect(component.panelDe()).toBe('/admin');
    });
  });

  describe('abrirAcceso', () => {
    it('delega en AccessDialogService.abrir con la pestaña pedida', () => {
      crear();
      component.abrirAcceso('login');
      expect(abrirMock).toHaveBeenCalledWith('login');

      component.abrirAcceso('signup');
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });
  });

  describe('menú móvil', () => {
    it('el botón de menú alterna menuAbierto', () => {
      crear();
      expect(component.menuAbierto()).toBe(false);

      fixture.nativeElement.querySelector('.menu-button').click();
      expect(component.menuAbierto()).toBe(true);

      fixture.nativeElement.querySelector('.menu-button').click();
      expect(component.menuAbierto()).toBe(false);
    });

    it('agrega la clase "menu-open" al body mientras el menú está abierto', () => {
      crear();
      component.menuAbierto.set(true);
      fixture.detectChanges();
      expect(document.body.classList.contains('menu-open')).toBe(true);

      component.menuAbierto.set(false);
      fixture.detectChanges();
      expect(document.body.classList.contains('menu-open')).toBe(false);
    });
  });

  describe('scroll', () => {
    it('onScroll marca scrolleado cuando se bajó más de 8px', () => {
      crear();
      Object.defineProperty(window, 'scrollY', { value: 20, configurable: true });
      component.onScroll();
      expect(component.scrolleado()).toBe(true);
    });

    it('onScroll no marca scrolleado cerca del top', () => {
      crear();
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
      component.onScroll();
      expect(component.scrolleado()).toBe(false);
    });
  });

  describe('ciclo de vida', () => {
    it('ngOnInit agrega la clase tema-landing al body', () => {
      crear();
      expect(document.body.classList.contains('tema-landing')).toBe(true);
    });

    it('ngOnDestroy saca tema-landing y menu-open del body', () => {
      crear();
      component.menuAbierto.set(true);
      fixture.detectChanges();

      fixture.destroy();

      expect(document.body.classList.contains('tema-landing')).toBe(false);
      expect(document.body.classList.contains('menu-open')).toBe(false);
    });
  });

  describe('estadísticas del hero', () => {
    // Bug real: "4 niveles" y "3 sucursales" estaban escritos a mano en el template, sin
    // relación con los arrays reales — si algún día se agrega una sucursal (o se saca un
    // nivel) el dato del hero queda desactualizado en silencio, mostrando un número que ya
    // no es cierto. Tienen que salir siempre de niveles.length / sucursales.length.
    it('"Niveles para avanzar" muestra niveles.length, no un número fijo', () => {
      crear();
      const dato = fixture.nativeElement.querySelector('.proof-item:first-child strong');
      expect(dato?.textContent?.trim()).toBe(String(component.niveles.length));
      expect(component.niveles.length).toBe(4);
    });

    it('"Sucursales para sumar" muestra sucursales.length, no un número fijo', () => {
      crear();
      const dato = fixture.nativeElement.querySelector('.proof-item:last-child strong');
      expect(dato?.textContent?.trim()).toBe(String(component.sucursales.length));
      expect(component.sucursales.length).toBe(3);
    });
  });

  describe('links internos: scroll suave consistente en toda la página', () => {
    // Bug real: a diferencia de TODOS los demás links a una sección de esta misma página
    // (nav de escritorio, menú móvil), "Descubrir el club" del hero no tenía el handler de
    // scrollASeccion — se quedaba con el salto instantáneo nativo del navegador en vez de
    // deslizarse suave como el resto. Cada link interno tiene que delegar en ScrollService.
    it('"Descubrir el club" (hero) desliza a "como-funciona" en vez de saltar', () => {
      crear();
      const link = enlace('Descubrir el club');
      const evento = new Event('click', { cancelable: true });
      const preventDefaultSpy = vi.spyOn(evento, 'preventDefault');

      link?.dispatchEvent(evento);

      expect(preventDefaultSpy).toHaveBeenCalled();
      expect(scrollToIdMock).toHaveBeenCalledWith('como-funciona');
    });

    it('"Cómo funciona" del nav de escritorio también delega en ScrollService', () => {
      crear();
      const link = fixture.nativeElement.querySelector('.desktop-nav a[href="#como-funciona"]');
      const evento = new Event('click', { cancelable: true });

      link?.dispatchEvent(evento);

      expect(scrollToIdMock).toHaveBeenCalledWith('como-funciona');
    });
  });
});
