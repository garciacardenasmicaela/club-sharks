import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { siFacebook, siInstagram, siTiktok, siWhatsapp } from 'simple-icons';
import { ScrollService } from '../../../core/services/scroll.service';
import { BrandIconComponent } from '../icon/brand-icon.component';

/**
 * Footer institucional, único para toda la app: nació en la landing (home.component.ts) y
 * se usa acá tal cual — mismo logo, mismos links, mismos íconos — para que /soporte,
 * /verificar y el portal del socio no tengan cada uno su propia versión recortada. Las
 * clases (.site-footer, .footer-nav, etc.) viven en el styles.scss global por el mismo
 * motivo: un componente Angular no ve el CSS scoped de otro.
 */
@Component({
  selector: 'app-footer',
  imports: [RouterLink, BrandIconComponent],
  template: `
    <footer class="site-footer">
      <div class="member-shell">
        <div class="footer-top">
          <div class="footer-brand">
            <a class="brand" routerLink="/" aria-label="Club Sharks, ir al inicio">
              <picture>
                <source srcset="/img/logo-sharks.webp" type="image/webp" />
                <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
              </picture>
            </a>
            <p>Comunidad, progreso y pertenencia. Una experiencia que acompaña tu movimiento.</p>
          </div>
          <div class="footer-nav">
            <div>
              <h3>Explorar</h3>
              <a routerLink="/" fragment="como-funciona" (click)="irASeccion('como-funciona', $event)">Cómo funciona</a>
              <a routerLink="/" fragment="niveles" (click)="irASeccion('niveles', $event)">Niveles</a>
              <a routerLink="/" fragment="beneficios" (click)="irASeccion('beneficios', $event)">Beneficios</a>
              <a href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer">Tienda online ↗</a>
            </div>
            <div>
              <h3>Ayuda y comunidad</h3>
              <a routerLink="/soporte">Soporte técnico</a>
              <span class="social-label">Seguinos</span>
              <div class="social-links" aria-label="Redes sociales y comunidad de Sharks">
                <a class="social-link" href="https://www.instagram.com/sharkstucuman?igsi=NXZiZWsydWozYnFu" target="_blank" rel="noopener noreferrer" aria-label="Instagram de Sharks Tucumán" title="Instagram">
                  <app-brand-icon [path]="brandIcons.instagram" />
                </a>
                <a class="social-link" href="https://www.tiktok.com/@sharkstucuman_?_r=1&_t=ZS-99Im9LzUpuh" target="_blank" rel="noopener noreferrer" aria-label="TikTok de Sharks Tucumán" title="TikTok">
                  <app-brand-icon [path]="brandIcons.tiktok" />
                </a>
                <a class="social-link" href="https://www.facebook.com/profile.php?id=100068814853561" target="_blank" rel="noopener noreferrer" aria-label="Facebook de Sharks Tucumán" title="Facebook">
                  <app-brand-icon [path]="brandIcons.facebook" />
                </a>
                <a class="social-link" href="https://wa.me/5493813038697" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp de Sharks Tucumán" title="WhatsApp">
                  <app-brand-icon [path]="brandIcons.whatsapp" />
                </a>
              </div>
            </div>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© {{ anioActual }} Club Sharks</span>
          <div><a routerLink="/privacidad">Privacidad</a><a routerLink="/terminos">Términos</a><span>v2.1</span></div>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  private readonly scrollService = inject(ScrollService);

  protected readonly brandIcons = {
    instagram: siInstagram.path,
    tiktok: siTiktok.path,
    facebook: siFacebook.path,
    whatsapp: siWhatsapp.path,
  };

  protected readonly anioActual = new Date().getFullYear();

  /**
   * El footer vive en todas las páginas, no solo en la landing — routerLink="/" [fragment]
   * ya alcanza para llegar ahí y scrollear cuando se hace click desde otra pantalla
   * (withInMemoryScrolling en app.config.ts). Pero si ya se está en "/" (por ejemplo,
   * scrolleado hasta este mismo footer), Angular Router ignora la navegación por ser a la
   * misma URL y el fragmento nunca dispara el scroll. Acá se soluciona a mano, delegando en
   * ScrollService: si la sección ya existe en el DOM de esta página, scrollea con el mismo
   * Lenis que usan los links del nav (no un scrollIntoView nativo aparte, que se sentía
   * como un salto brusco al lado del resto de la página) y cancela la navegación del
   * router; si no existe (estamos en otra ruta), se deja que el routerLink navegue normal a
   * "/" y el anchorScrolling del router hace el resto al llegar.
   */
  irASeccion(id: string, evento: Event): void {
    if (this.scrollService.scrollToId(id)) {
      evento.preventDefault();
    }
  }
}
