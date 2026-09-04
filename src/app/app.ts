import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { AccessDialogComponent } from './features/auth/access-dialog/access-dialog.component';
import { AlertComponent } from './shared/components/alert/alert.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';

const CLAVE_RECARGA = 'club-sharks:recarga-por-chunk';

/**
 * Rutas con su propio shell de página logueada (el portal del socio y el admin), que traen
 * su propio nav — completamente distinto del sitio público — en vez del `HeaderComponent`/
 * `FooterComponent` de acá. La landing NO está acá: monta ella misma esos mismos
 * `HeaderComponent`/`FooterComponent` en su propio template (ver home.component.ts) en vez
 * de recibirlos de `app.html`, pero es el idéntico componente que usa el resto del sitio
 * público (/soporte, /terminos, /privacidad, /verificar) — un solo nav y un solo footer
 * para toda la app fuera de las áreas logueadas, no una versión "genérica" recortada.
 */
const RUTAS_EXACTAS_CON_CHROME_PROPIO = new Set(['/']);
const PREFIJOS_CON_CHROME_PROPIO = ['/socio', '/admin'];

function tieneChromePropio(url: string): boolean {
  return RUTAS_EXACTAS_CON_CHROME_PROPIO.has(url) || PREFIJOS_CON_CHROME_PROPIO.some((p) => url.startsWith(p));
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent, AccessDialogComponent, AlertComponent],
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
        // Admin y el portal del socio traen su propio shell/nav; todo lo demás (incluida
        // la landing, que lo monta ella misma) usa el mismo HeaderComponent/FooterComponent.
        this.mostrarChromeGenerico.set(!tieneChromePropio(evento.urlAfterRedirects.split('?')[0].split('#')[0]));
      }
    });
  }
}
