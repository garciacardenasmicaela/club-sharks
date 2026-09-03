import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { siFacebook, siInstagram, siTiktok, siWhatsapp } from 'simple-icons';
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
              <a routerLink="/" fragment="como-funciona">Cómo funciona</a>
              <a routerLink="/" fragment="niveles">Niveles</a>
              <a routerLink="/" fragment="beneficios">Beneficios</a>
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
                <span class="social-link is-pending" role="img" aria-label="Comunidad de WhatsApp, enlace pendiente de creación" title="Comunidad de WhatsApp · enlace pendiente">
                  <app-brand-icon [path]="brandIcons.whatsapp" />
                </span>
              </div>
              <small class="social-status">Comunidad de WhatsApp: enlace pendiente de creación.</small>
            </div>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© {{ anioActual }} Club Sharks</span>
          <div><span>Privacidad · pendiente</span><span>Términos · pendiente</span><span>v2.0</span></div>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  protected readonly brandIcons = {
    instagram: siInstagram.path,
    tiktok: siTiktok.path,
    facebook: siFacebook.path,
    whatsapp: siWhatsapp.path,
  };

  protected readonly anioActual = new Date().getFullYear();
}
