import { Component, HostListener, OnDestroy, OnInit, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { siFacebook, siInstagram, siTiktok, siWhatsapp } from 'simple-icons';
import { AuthService } from '../../core/services/auth.service';
import { AccessDialogComponent } from '../auth/access-dialog/access-dialog.component';
import { BrandIconComponent } from '../../shared/components/icon/brand-icon.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import * as icons from '../../shared/components/icon/lucide-icons';

/**
 * Landing pública, porteada del handoff de diseño (index.html adjunto). Trae su propio
 * header y footer — por eso la ruta raíz está marcada en `App` para no mostrar el
 * navbar/footer genéricos encima.
 *
 * "Ingresar"/"Ser parte" abren el modal de acceso (AccessDialogComponent) sin salir de la
 * página. /ingresar y /registro siguen existiendo como rutas propias además del modal —
 * hace falta poder entrar por URL directa, y es a donde un gestor de contraseñas redirige
 * al guardar la cuenta.
 *
 * Animaciones (GSAP + Lenis, solo en la landing): scroll suave con Lenis enganchado al ticker de
 * GSAP, entrada del hero con ScrollTrigger para las revelaciones al bajar, y un parallax
 * sutil de las fotos en desktop. Todo se arma en `afterNextRender` (nunca en el servidor) y
 * se apaga por completo si el visitante pidió `prefers-reduced-motion`.
 */
@Component({
  selector: 'app-home',
  imports: [RouterLink, IconComponent, BrandIconComponent, AccessDialogComponent],
  styleUrl: './home.component.scss',
  template: `
    <a class="skip-link" href="#contenido">Saltar al contenido</a>

    <header class="site-header" [class.is-scrolled]="scrolleado()">
      <div class="container header-inner">
        <a class="brand" routerLink="/" aria-label="Club Sharks, ir al inicio">
          <picture>
            <source srcset="/img/logo-sharks.webp" type="image/webp" />
            <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
          </picture>
        </a>

        <nav class="desktop-nav" aria-label="Navegación principal">
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#niveles">Niveles</a>
          <a href="#beneficios">Beneficios</a>
          <a href="#comunidad">Comunidad</a>
          <a href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer">Tienda ↗</a>
        </nav>

        <div class="header-actions">
          @if (auth.estaLogueado()) {
            <a class="button button-small button-primary" [routerLink]="panelDe()">
              <span>Mi panel</span><span aria-hidden="true">↗</span>
            </a>
          } @else {
            <button class="text-action" type="button" (click)="abrirAcceso('login')">Ingresar</button>
            <button class="button button-small button-primary" type="button" (click)="abrirAcceso('signup')">
              Ser parte <span aria-hidden="true">↗</span>
            </button>
          }
          <button
            class="menu-button"
            type="button"
            aria-label="Abrir menú"
            aria-controls="mobile-menu"
            [attr.aria-expanded]="menuAbierto()"
            (click)="menuAbierto.set(!menuAbierto())"
          >
            <span></span><span></span>
          </button>
        </div>
      </div>
    </header>

    <div class="mobile-menu" id="mobile-menu" [attr.aria-hidden]="!menuAbierto()" [class.is-open]="menuAbierto()">
      <nav aria-label="Navegación móvil">
        <a href="#como-funciona" (click)="menuAbierto.set(false)"><span>01</span>Cómo funciona</a>
        <a href="#niveles" (click)="menuAbierto.set(false)"><span>02</span>Niveles</a>
        <a href="#beneficios" (click)="menuAbierto.set(false)"><span>03</span>Beneficios</a>
        <a href="#comunidad" (click)="menuAbierto.set(false)"><span>04</span>Comunidad</a>
        <a href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer"><span>05</span>Tienda online ↗</a>
      </nav>
      @if (auth.estaLogueado()) {
        <a class="button button-primary" [routerLink]="panelDe()">Ir a mi panel</a>
      } @else {
        <button class="button button-primary" type="button" (click)="abrirAcceso('login')">Ingresar a Club Sharks</button>
      }
      <p>Sumá puntos. Subí de nivel. Sentite parte.</p>
    </div>

    <main id="contenido" tabindex="-1">
      <section class="hero" id="inicio" aria-labelledby="hero-title">
        <picture class="hero-media" aria-hidden="true">
          <source
            srcset="/img/hero-entrenamiento-sm.webp 960w, /img/hero-entrenamiento.webp 1672w"
            sizes="100vw"
            type="image/webp"
          />
          <img src="/img/hero-entrenamiento.jpg" alt="" width="1672" height="941" fetchpriority="high" />
        </picture>
        <div class="hero-shade" aria-hidden="true"></div>
        <div class="hero-grid" aria-hidden="true"></div>

        <div class="container hero-inner">
          <div class="hero-copy">
            <div class="hero-kicker"><span class="live-dot" aria-hidden="true"></span>Membresía Club Sharks</div>
            <h1 id="hero-title">
              <span class="hero-line"><span>Tu esfuerzo.</span></span>
              <span class="hero-line hero-line-accent"><span>Tu nivel.</span></span>
              <span class="hero-line"><span>Tu tribu.</span></span>
            </h1>
            <p class="hero-lead">
              Cada compra te hace avanzar. Convertí tus puntos en experiencias, subí de nivel y
              desbloqueá una forma distinta de vivir Sharks.
            </p>
            <div class="hero-actions">
              @if (auth.estaLogueado()) {
                <a class="button button-primary" [routerLink]="panelDe()">
                  <span>Ir a mi panel</span><span class="button-arrow" aria-hidden="true">↗</span>
                </a>
              } @else {
                <button class="button button-primary" type="button" (click)="abrirAcceso('signup')">
                  <span>Quiero ser parte</span><span class="button-arrow" aria-hidden="true">↗</span>
                </button>
              }
              <a class="button button-ghost" href="#como-funciona"><span>Descubrir el club</span><span aria-hidden="true">↓</span></a>
            </div>
          </div>

          <dl class="hero-proof" aria-label="Datos destacados de Club Sharks">
            <div class="proof-item"><dd><strong>4</strong></dd><dt>Niveles para avanzar</dt></div>
            <div class="proof-item"><dd><strong class="proof-word">Beneficios</strong></dd><dt>Pensados para acompañarte</dt></div>
            <div class="proof-item"><dd><strong>3</strong></dd><dt>Sucursales para sumar</dt></div>
          </dl>
        </div>
      </section>

      <div class="marquee" aria-label="Sumá puntos, subí de nivel, canjeá premios y sentite parte">
        <div class="marquee-track" aria-hidden="true">
          <span>Sumá puntos</span><b>◆</b><span>Subí de nivel</span><b>◆</b><span>Canjeá premios</span><b>◆</b><span>Sentite parte</span><b>◆</b>
          <span>Sumá puntos</span><b>◆</b><span>Subí de nivel</span><b>◆</b><span>Canjeá premios</span><b>◆</b><span>Sentite parte</span><b>◆</b>
        </div>
      </div>

      <section class="story section-light" id="como-funciona" aria-labelledby="story-title">
        <div class="container">
          <div class="editorial-heading">
            <div class="section-label"><span>01</span>Cómo funciona</div>
            <div class="heading-copy">
              <h2 id="story-title">Más que comprar.<br /><em>Es avanzar.</em></h2>
              <p>
                Club Sharks convierte lo que ya hacés en una experiencia que continúa. Tu actividad
                suma, tu nivel crece y cada logro abre algo nuevo.
              </p>
            </div>
          </div>

          <ol class="steps">
            <li class="step-card">
              <div class="step-top"><span class="step-number">Paso 01</span></div>
              <div class="step-icon" aria-hidden="true"><app-icon [node]="icons.userRoundPlus" [size]="32" /></div>
              <div class="step-copy"><h3>Registrate</h3><p>Creá tu cuenta y recibí una credencial digital única para identificarte.</p></div>
            </li>
            <li class="step-card">
              <div class="step-top"><span class="step-number">Paso 02</span></div>
              <div class="step-icon" aria-hidden="true"><app-icon [node]="icons.scanQrCode" [size]="32" /></div>
              <div class="step-copy"><h3>Sumá puntos</h3><p>Presentá tu DNI o código QR. Cada compra acredita nuevos puntos.</p></div>
            </li>
            <li class="step-card">
              <div class="step-top"><span class="step-number">Paso 03</span></div>
              <div class="step-icon" aria-hidden="true"><app-icon [node]="icons.chartNoAxesCombined" [size]="32" /></div>
              <div class="step-copy"><h3>Subí de nivel</h3><p>Tu actividad te acerca a mejores categorías y beneficios exclusivos.</p></div>
            </li>
            <li class="step-card">
              <div class="step-top"><span class="step-number">Paso 04</span></div>
              <div class="step-icon" aria-hidden="true"><app-icon [node]="icons.gift" [size]="32" /></div>
              <div class="step-copy"><h3>Canjeá premios</h3><p>Elegí productos y experiencias desde tu catálogo personal.</p></div>
            </li>
          </ol>
        </div>
      </section>

      <section class="membership" id="niveles" aria-labelledby="levels-title">
        <div class="membership-glow" aria-hidden="true"></div>
        <div class="container">
          <div class="editorial-heading editorial-heading-dark">
            <div class="section-label"><span>02</span>Tu progreso se ve</div>
            <div class="heading-copy">
              <h2 id="levels-title">Cada nivel abre<br /><em>algo nuevo.</em></h2>
              <p>Una ruta clara para reconocer tu constancia. Cuatro identidades, beneficios crecientes y una misma comunidad.</p>
            </div>
          </div>

          <div class="level-list">
            @for (nivel of niveles; track nivel.id) {
              <article class="level-card" [class]="'level-' + nivel.id">
                <div class="level-top"><span>{{ nivel.orden }}</span><small>{{ nivel.etapa }}</small></div>
                <div class="metal-badge">
                  <img src="/img/logo-sharks.webp" [alt]="'Insignia Sharks nivel ' + nivel.nombre" width="1200" height="733" />
                  <i aria-hidden="true"></i>
                </div>
                <div class="level-copy">
                  <h3>{{ nivel.nombre }}</h3>
                  <p>{{ nivel.copy }}</p>
                  <span class="level-benefit">{{ nivel.beneficio }}</span>
                </div>
              </article>
            }
          </div>
          <p class="data-note">Los requisitos y porcentajes definitivos se incorporarán con la información comercial validada.</p>
        </div>
      </section>

      <section class="benefits" id="beneficios" aria-labelledby="benefits-title">
        <div class="container">
          <div class="benefits-intro">
            <div>
              <div class="section-label"><span>03</span>Beneficios para moverte</div>
              <h2 id="benefits-title">Premios que<br /><em>sí querés usar.</em></h2>
            </div>
            <p>Productos, experiencias y alianzas pensadas para acompañarte dentro y fuera del entrenamiento.</p>
          </div>

          <div class="benefit-grid">
            <article class="benefit-card benefit-featured">
              <picture>
                <source srcset="/img/beneficio-outdoor.webp 640w, /img/beneficio-outdoor@2x.webp 960w" sizes="(max-width: 760px) 100vw, 58vw" type="image/webp" />
                <img src="/img/beneficio-outdoor.jpg" alt="Socia de Club Sharks entrenando al aire libre" width="960" height="1280" loading="lazy" decoding="async" />
              </picture>
              <div class="benefit-overlay"></div>
              <div class="benefit-tag">Experiencias</div>
              <div class="benefit-copy">
                <span>Movimiento 01</span><h3>Entrená con tu tribu.</h3><p>Accesos, clases y experiencias para seguir avanzando.</p>
                <button class="card-link" type="button" (click)="abrirAcceso('signup')">Descubrir beneficios <i aria-hidden="true">↗</i></button>
              </div>
            </article>
            <article class="benefit-card">
              <picture>
                <source srcset="/img/comunidad-bolso@2x.webp 640w, /img/comunidad-bolso.webp 960w" sizes="(max-width: 760px) 100vw, 38vw" type="image/webp" />
                <img src="/img/comunidad-bolso@2x.webp" alt="Socia de Club Sharks llegando a entrenar con su bolso deportivo" width="960" height="1280" loading="lazy" decoding="async" />
              </picture>
              <div class="benefit-overlay"></div>
              <div class="benefit-tag">Productos</div>
              <div class="benefit-copy">
                <span>Movimiento 02</span><h3>Equipate para más.</h3><p>Artículos deportivos seleccionados para acompañar tus objetivos.</p>
                <a class="card-link" href="https://www.sharkstucuman.com.ar" target="_blank" rel="noopener noreferrer">Ir a la tienda <i aria-hidden="true">↗</i></a>
              </div>
            </article>
            <article class="benefit-card benefit-wide">
              <picture>
                <source srcset="/img/categoria-1@2x.webp 640w, /img/categoria-1@2x.webp 960w" sizes="100vw" type="image/webp" />
                <img src="/img/comunidad-entrenador.jpg" alt="Entrenador de la comunidad Club Sharks" width="960" height="1280" loading="lazy" decoding="async" />
              </picture>
              <div class="benefit-overlay"></div>
              <div class="benefit-tag">Comercios aliados</div>
              <div class="benefit-copy">
                <span>Movimiento 03</span><h3>Tu bienestar continúa.</h3><p>Beneficios en entrenamiento, nutrición y rendimiento.</p>
                <button class="card-link" type="button" (click)="abrirAcceso('signup')">Explorar alianzas <i aria-hidden="true">↗</i></button>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section class="community" id="comunidad" aria-labelledby="community-title">
        <div class="community-media" aria-hidden="true">
          <picture>
            <source srcset="/img/hero-entrenamiento-sm.webp 960w, /img/hero-entrenamiento.webp 1672w" sizes="100vw" type="image/webp" />
            <img src="/img/hero-entrenamiento-sm.jpg" alt="" width="1672" height="941" loading="lazy" decoding="async" />
          </picture>
        </div>
        <div class="community-shade" aria-hidden="true"></div>
        <div class="container community-inner">
          <div class="section-label"><span>04</span>La tribu te espera</div>
          <h2 id="community-title">Moverte es personal.<br /><em>Avanzar es en equipo.</em></h2>
          <p>Tu próxima compra puede ser el comienzo. Activá tu carnet digital y empezá a construir tu recorrido en Club Sharks.</p>
          @if (!auth.estaLogueado()) {
            <button class="button button-light" type="button" (click)="abrirAcceso('signup')"><span>Crear mi cuenta</span><span aria-hidden="true">↗</span></button>
          }
        </div>
      </section>

      <section class="categories" aria-label="Categorías de comercios afiliados">
        <!-- En desktop entran las 4 sin cortarse: fila fija. En mobile no entran, así que
             se muestra en su lugar una cinta que se desplaza sola (mismo mecanismo que el
             marquee de arriba), para no cortar el texto a la mitad. -->
        <div class="container category-row">
          <span>Entrenamiento</span><i>+</i><span>Nutrición</span><i>+</i><span>Bienestar</span><i>+</i><span>Rendimiento</span>
        </div>
        <div class="category-marquee" aria-hidden="true">
          <div class="category-marquee-track">
            <span>Entrenamiento</span><i>+</i><span>Nutrición</span><i>+</i><span>Bienestar</span><i>+</i><span>Rendimiento</span><i>+</i>
            <span>Entrenamiento</span><i>+</i><span>Nutrición</span><i>+</i><span>Bienestar</span><i>+</i><span>Rendimiento</span><i>+</i>
          </div>
        </div>
      </section>

      <section class="locations-section" aria-labelledby="locations-title">
        <div class="container">
          <div class="locations-heading">
            <span>Nuestras sucursales</span>
            <div><h2 id="locations-title">Dónde encontrarnos.</h2><p>Elegí la sede más cercana y abrí la ubicación directamente en Google Maps.</p></div>
          </div>
          <div class="locations">
            @for (sucursal of sucursales; track sucursal.nombre) {
              <article>
                <span>{{ sucursal.orden }}</span>
                <address>
                  <h3>{{ sucursal.nombre }}</h3>
                  <p>{{ sucursal.direccion }}</p>
                  <a [href]="sucursal.mapa" target="_blank" rel="noopener noreferrer">Cómo llegar ↗</a>
                </address>
              </article>
            }
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="container">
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
              <a href="#como-funciona">Cómo funciona</a>
              <a href="#niveles">Niveles</a>
              <a href="#beneficios">Beneficios</a>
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

    <app-access-dialog #accessDialog />
  `,
})
export class HomeComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly accessDialog = viewChild.required(AccessDialogComponent);

  protected readonly icons = icons;
  protected readonly brandIcons = {
    instagram: siInstagram.path,
    tiktok: siTiktok.path,
    facebook: siFacebook.path,
    whatsapp: siWhatsapp.path,
  };

  readonly anioActual = new Date().getFullYear();
  readonly scrolleado = signal(false);
  readonly menuAbierto = signal(false);

  readonly niveles = [
    { id: 'bronze', orden: '01', etapa: 'Inicio de la ruta', nombre: 'Cobre', copy: 'Entrá a la tribu, empezá a sumar y activá tus primeros canjes.', beneficio: 'Primeros beneficios' },
    { id: 'silver', orden: '02', etapa: 'Más posibilidades', nombre: 'Silver', copy: 'Accedé a mejores recompensas y beneficios seleccionados.', beneficio: 'Beneficios mejorados' },
    { id: 'gold', orden: '03', etapa: 'Experiencia premium', nombre: 'Gold', copy: 'Disfrutá prioridad, promociones únicas y alianzas destacadas.', beneficio: 'Acceso prioritario' },
    { id: 'elite', orden: '04', etapa: 'Máximo rango', nombre: 'Elite', copy: 'Viví la experiencia Sharks completa y su nivel más exclusivo.', beneficio: 'Experiencia completa' },
  ];

  readonly sucursales = [
    { orden: '01', nombre: 'San Miguel de Tucumán', direccion: 'San Juan 674, San Miguel de Tucumán.', mapa: 'https://maps.app.goo.gl/wsGQzSXFNMfvKRMB8' },
    { orden: '02', nombre: 'Yerba Buena', direccion: 'Av. Aconquija 2127, Yerba Buena.', mapa: 'https://maps.app.goo.gl/j7v2xB8H3K9HCMUE8' },
    { orden: '03', nombre: 'Concepción', direccion: 'Dr. Nicolás Avellaneda 73, Concepción.', mapa: 'https://maps.app.goo.gl/ZuVBdu4NGmrsSJCZ6' },
  ];

  private lenis?: Lenis;
  private tickerCallback?: (tiempo: number) => void;
  private contextoAnimaciones?: gsap.Context;

  constructor() {
    // El bloqueo de scroll del menú móvil vive en el <body> real, no en este componente.
    effect(() => document.body.classList.toggle('menu-open', this.menuAbierto()));

    // Nunca en el servidor: Lenis y ScrollTrigger necesitan window/document reales.
    afterNextRender(() => this.configurarAnimaciones());
  }

  ngOnInit(): void {
    document.body.classList.add('tema-landing');
  }

  ngOnDestroy(): void {
    document.body.classList.remove('tema-landing', 'menu-open');
    this.contextoAnimaciones?.revert();
    if (this.tickerCallback) gsap.ticker.remove(this.tickerCallback);
    this.lenis?.destroy();
  }

  /**
   * Arma el scroll suave (Lenis) y las animaciones de entrada/scroll (GSAP+ScrollTrigger).
   * Con `prefers-reduced-motion` no se instancia nada de esto: la página queda tal cual la
   * pinta el CSS, sin scroll hijackeado ni elementos animándose.
   */
  private configurarAnimaciones(): void {
    const prefiereMenosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefiereMenosMovimiento) return;

    gsap.registerPlugin(ScrollTrigger);

    this.lenis = new Lenis({ duration: 1.05, easing: (t) => 1 - Math.pow(1 - t, 3) });
    this.tickerCallback = (tiempo) => this.lenis?.raf(tiempo * 1000);
    gsap.ticker.add(this.tickerCallback);
    gsap.ticker.lagSmoothing(0);
    this.lenis.on('scroll', ScrollTrigger.update);

    this.contextoAnimaciones = gsap.context(() => {
      this.animarEntradaHero();
      this.animarRevelados();
      if (window.innerWidth >= 1024) this.animarParallax();
    });
  }

  /** Entrada del hero: líneas del título deslizándose desde su máscara, y el resto en cascada. */
  private animarEntradaHero(): void {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero-kicker', { opacity: 0, y: 16, duration: 0.6 })
      .from('.hero-line > span', { yPercent: 110, duration: 0.85, stagger: 0.12 }, '-=0.3')
      .from('.hero-lead', { opacity: 0, y: 16, duration: 0.6 }, '-=0.45')
      .from('.hero-actions', { opacity: 0, y: 16, duration: 0.6 }, '-=0.4')
      .from('.hero-proof .proof-item', { opacity: 0, y: 12, duration: 0.5, stagger: 0.08 }, '-=0.3');

    // Los dos datos numéricos del hero ("4 niveles", "3 sucursales") cuentan hacia arriba;
    // "Beneficios" (el del medio) es una palabra, no un número, así que se deja como está.
    gsap.utils.toArray<HTMLElement>('.hero-proof strong').forEach((el) => {
      const valor = Number(el.textContent);
      if (!valor) return;
      const contador = { n: 0 };
      gsap.to(contador, {
        n: valor,
        duration: 1,
        delay: 0.5,
        ease: 'power2.out',
        onUpdate: () => (el.textContent = String(Math.round(contador.n))),
      });
    });
  }

  /** Revelados al hacer scroll: título de cada sección y sus grupos de tarjetas, en cascada. */
  private animarRevelados(): void {
    gsap.utils.toArray<HTMLElement>('.editorial-heading').forEach((el) => {
      gsap.from(el, {
        opacity: 0,
        y: 24,
        duration: 0.7,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 82%' },
      });
    });

    gsap.from('.step-card', {
      opacity: 0,
      y: 28,
      duration: 0.6,
      ease: 'power3.out',
      stagger: 0.12,
      scrollTrigger: { trigger: '.steps', start: 'top 78%' },
    });

    gsap.from('.level-card', {
      opacity: 0,
      y: 28,
      duration: 0.6,
      ease: 'power3.out',
      stagger: 0.1,
      scrollTrigger: { trigger: '.level-list', start: 'top 78%' },
    });

    gsap.from('.benefit-card', {
      opacity: 0,
      y: 32,
      duration: 0.65,
      ease: 'power3.out',
      stagger: 0.12,
      scrollTrigger: { trigger: '.benefit-grid', start: 'top 78%' },
    });

    gsap.from('.community-inner > *', {
      opacity: 0,
      y: 24,
      duration: 0.6,
      ease: 'power3.out',
      stagger: 0.08,
      scrollTrigger: { trigger: '.community', start: 'top 70%' },
    });

    gsap.from('.locations article', {
      opacity: 0,
      y: 24,
      duration: 0.6,
      ease: 'power3.out',
      stagger: 0.1,
      scrollTrigger: { trigger: '.locations', start: 'top 80%' },
    });
  }

  /** Parallax sutil de las fotos grandes, solo desktop (en mobile no vale la pena el costo). */
  private animarParallax(): void {
    gsap.utils.toArray<HTMLElement>('.hero-media img, .community-media img').forEach((img) => {
      const seccion = img.closest<HTMLElement>('.hero, .community');
      if (!seccion) return;
      gsap.fromTo(
        img,
        { yPercent: -6, scale: 1.12 },
        {
          yPercent: 6,
          scale: 1.12,
          ease: 'none',
          scrollTrigger: { trigger: seccion, start: 'top bottom', end: 'bottom top', scrub: true },
        },
      );
    });
  }

  panelDe(): string {
    return this.auth.esAdmin() ? '/admin' : '/socio';
  }

  abrirAcceso(tab: 'login' | 'signup'): void {
    this.accessDialog().abrir(tab);
  }

  @HostListener('window:scroll')
  onScroll(): void {
    this.scrolleado.set(window.scrollY > 8);
  }
}
