import { Component, inject } from '@angular/core';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { FooterComponent } from './shared/components/footer/footer.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';

const CLAVE_RECARGA = 'club-sharks:recarga-por-chunk';

@Component({ selector: 'app-root', imports: [RouterOutlet, NavbarComponent, FooterComponent], templateUrl: './app.html', styleUrl: './app.scss' })
export class App {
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
      }
    });
  }
}
