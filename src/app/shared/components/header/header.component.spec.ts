import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ScrollService } from '../../../core/services/scroll.service';
import { AccessDialogService } from '../../../features/auth/access-dialog/access-dialog.service';
import { HeaderComponent } from './header.component';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let component: HeaderComponent;
  let estaLogueado: ReturnType<typeof vi.fn>;
  let esAdmin: ReturnType<typeof vi.fn>;
  let abrirMock: ReturnType<typeof vi.fn>;
  let scrollToIdMock: ReturnType<typeof vi.fn>;

  function crear() {
    fixture = TestBed.createComponent(HeaderComponent);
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
    estaLogueado = vi.fn().mockReturnValue(false);
    esAdmin = vi.fn().mockReturnValue(false);
    abrirMock = vi.fn();
    scrollToIdMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [HeaderComponent],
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
    document.body.classList.remove('menu-open');
  });

  it('se crea correctamente', () => {
    crear();
    expect(component).toBeTruthy();
  });

  describe('sin sesión iniciada', () => {
    beforeEach(() => crear());

    it('muestra los botones de acceso, no el link "Mi panel"', () => {
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Ingresar');
      expect(texto).toContain('Ser parte');
      expect(texto).not.toContain('Mi panel');
    });

    it('clickear "Ingresar" abre el modal en la pestaña login', () => {
      boton('Ingresar')?.click();
      expect(abrirMock).toHaveBeenCalledWith('login');
    });

    it('clickear "Ser parte" abre el modal en la pestaña signup', () => {
      boton('Ser parte')?.click();
      expect(abrirMock).toHaveBeenCalledWith('signup');
    });

    it('clickear "Ingresar a Club Sharks" del menú móvil abre el modal en login', () => {
      boton('Ingresar a Club Sharks')?.click();
      expect(abrirMock).toHaveBeenCalledWith('login');
    });
  });

  describe('con sesión iniciada', () => {
    it('muestra "Mi panel" en vez de los botones de acceso', () => {
      estaLogueado.mockReturnValue(true);
      crear();
      const texto = fixture.nativeElement.textContent as string;
      expect(texto).toContain('Mi panel');
      expect(texto).not.toContain('Ser parte');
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

    it('ngOnDestroy saca "menu-open" del body aunque el menú haya quedado abierto', () => {
      crear();
      component.menuAbierto.set(true);
      fixture.detectChanges();

      fixture.destroy();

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

  describe('irASeccion: links a secciones de la landing', () => {
    // Este header se monta en TODA la app (landing, /soporte, /terminos, etc.), no solo en
    // el inicio — routerLink="/" + fragment alcanza para llegar ahí y scrollear desde otra
    // pantalla (anchorScrolling en app.config.ts). Si la sección YA existe en esta misma
    // página (estamos en el inicio), se scrollea a mano con el Lenis de la landing vía
    // ScrollService y se cancela esa navegación — mismo patrón que FooterComponent.
    it('"Cómo funciona" delega en ScrollService y cancela la navegación si la sección existe acá', () => {
      scrollToIdMock.mockReturnValue(true);
      crear();
      const link = enlace('Cómo funciona');
      const evento = new Event('click', { cancelable: true });
      const preventDefaultSpy = vi.spyOn(evento, 'preventDefault');

      link?.dispatchEvent(evento);

      expect(scrollToIdMock).toHaveBeenCalledWith('como-funciona');
      expect(preventDefaultSpy).toHaveBeenCalled();
    });

    it('si la sección no existe acá (otra ruta), deja que el routerLink navegue a "/"', () => {
      scrollToIdMock.mockReturnValue(false);
      crear();
      const link = enlace('Niveles');
      const evento = new Event('click', { cancelable: true });
      const preventDefaultSpy = vi.spyOn(evento, 'preventDefault');

      link?.dispatchEvent(evento);

      expect(scrollToIdMock).toHaveBeenCalledWith('niveles');
      expect(preventDefaultSpy).not.toHaveBeenCalled();
    });
  });

  it('el link a la tienda abre en una pestaña nueva', () => {
    crear();
    const link = enlace('Tienda ↗');
    expect(link?.getAttribute('href')).toBe('https://www.sharkstucuman.com.ar');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('el logo lleva al inicio', () => {
    crear();
    const logo: HTMLAnchorElement = fixture.nativeElement.querySelector('a.brand');
    expect(logo.getAttribute('href')).toBe('/');
  });
});
