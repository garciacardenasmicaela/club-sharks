import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { AccessDialogComponent } from './features/auth/access-dialog/access-dialog.component';
import { AlertComponent } from './shared/components/alert/alert.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';

const CLAVE_RECARGA = 'club-sharks:recarga-por-chunk';

/**
 * Rutas que ya tienen su propio header/footer rediseñado (traen el suyo en el propio
 * template de la página, o en el shell que las envuelve) y por eso no usan el navbar/footer
 * genéricos de acá. Se va a ir agregando a medida que el rediseño llegue al resto de las
 * secciones.
 */
const RUTAS_EXACTAS_CON_CHROME_PROPIO = new Set(['/']);
const PREFIJOS_CON_CHROME_PROPIO = ['/socio', '/admin'];

function tieneChromePropio(url: string): boolean {
  return RUTAS_EXACTAS_CON_CHROME_PROPIO.has(url) || PREFIJOS_CON_CHROME_PROPIO.some((p) => url.startsWith(p));
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NavbarComponent, FooterComponent, AccessDialogComponent, AlertComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly mostrarChromeGenerico = signal(true);

  constructor() {
    // Si alguien tiene la pestaña abierta desde antes de un deploy, el bundle que corre en
    // su navegador todavía apunta a los chunks lazy de la versión vieja — cuando el router
    // intenta cargar uno para navegar a una sección (Premios, Cupones, etc.), el archivo ya
    // no existe y la navegación falla en silencio: el link "no hace nada". Recargamos una
    // sola vez para traer la versión actual en vez de dejar el botón muerto.
    const router = inject(Router);
    router.events.subscribe((evento) => {
      if (evento instanceof NavigationError) {
        try {
          if (!sessionStorage.getItem(CLAVE_RECARGA)) {
            sessionStorage.setItem(CLAVE_RECARGA, '1');
            window.location.reload();
          }
        } catch {
          window.location.reload();
        }
      } else if (evento instanceof NavigationEnd) {
        try {
          sessionStorage.removeItem(CLAVE_RECARGA);
        } catch {
          // Sin sessionStorage no hay guarda contra el loop, pero tampoco hay mucho más
          // por hacer acá: es un caso raro (navegación privada muy restrictiva).
        }
        // La ruta raíz y el portal del socio ya traen su propio header/footer (rediseño);
        // el resto sigue con el navbar/footer genéricos hasta que le toque su turno.
        this.mostrarChromeGenerico.set(!tieneChromePropio(evento.urlAfterRedirects.split('?')[0].split('#')[0]));
      }
    });
  }
}
