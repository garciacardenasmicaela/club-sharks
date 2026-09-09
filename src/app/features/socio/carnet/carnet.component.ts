import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import * as QRCode from 'qrcode';
import { tierDef } from '../../../core/config/club-rules';
import { AuthService } from '../../../core/services/auth.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import * as icons from '../../../shared/components/icon/lucide-icons';
import { enmascararDni } from '../../../core/utils/mask';

/** Prefijo del contenido del QR, para que la caja distinga un carnet de cualquier otro código. */
export const PREFIJO_QR_CARNET = 'SHARKS:';

@Component({
  selector: 'app-carnet',
  imports: [DecimalPipe, IconComponent, InlineAlertComponent],
  template: `
    <div class="member-heading panel-heading">
      <div>
        <span class="member-eyebrow">Identificación personal</span>
        <h1>Mi carnet digital</h1>
        <p>Mostrá este código en el mostrador para identificarte y sumar puntos al instante, sin tener que decir tu DNI.</p>
      </div>
      <span class="status-pill"><app-icon [node]="icons.badgeCheck" [size]="16" /> Credencial activa</span>
    </div>

    @if (error()) {
      <app-inline-alert>{{ error() }}</app-inline-alert>
    }

    @if (socio(); as s) {
      <div class="carnet-layout">
        <article class="digital-pass" [attr.aria-label]="'Carnet digital de ' + s.nombre">
          <div class="pass-glow" aria-hidden="true"></div>
          <div class="pass-top">
            <picture>
              <source srcset="/img/logo-sharks.webp" type="image/webp" />
              <img src="/img/logo-sharks.png" alt="Sharks" width="1200" height="733" />
            </picture>
            <span>Carnet digital</span>
          </div>
          <div class="pass-body">
            <span class="pass-level" [class]="'badge-' + s.tier">Nivel {{ nivel(s.tier) }}</span>
            <h2>{{ s.nombre }} {{ s.apellido }}</h2>
            <!-- Puntos (define el nivel) y créditos (lo que se puede canjear) por
                 separado, a pedido explícito: sin esto, el carnet no aclaraba ninguno de
                 los dos y se prestaba a confundir "cuánto me falta para el próximo nivel"
                 con "cuánto tengo para gastar ya". -->
            <dl>
              <div><dt>DNI</dt><dd>{{ dniEnmascarado() }}</dd></div>
              <div><dt>Puntos vigentes</dt><dd>{{ s.puntosVigentes | number: '1.0-0' }}</dd></div>
              <div><dt>Créditos disponibles</dt><dd>{{ s.puntosDisponibles | number: '1.0-0' }}</dd></div>
              <div><dt>Socio desde</dt><dd>{{ desde(s.creadoEn) }}</dd></div>
            </dl>
          </div>
          <div class="pass-qr" aria-label="Código QR de tu carnet, para escanear en caja">
            <span><canvas #qr role="img"></canvas></span>
            <small>Presentalo<br />en caja</small>
          </div>
          <div class="pass-footer">
            <span>{{ s.activo ? 'Socio activo' : 'Socio inactivo' }}</span>
            <strong>CLUB SHARKS</strong>
          </div>
        </article>

        <aside class="carnet-help surface-card">
          <span class="card-kicker">Cómo usarlo</span>
          <h2>Sumá puntos sin demoras.</h2>
          <ol>
            <li><span>01</span><div><strong>Abrí tu carnet</strong><p>Tenelo preparado antes de llegar a caja.</p></div></li>
            <li><span>02</span><div><strong>Mostrá tu código</strong><p>El equipo Sharks va a escanear tu identificación.</p></div></li>
            <li><span>03</span><div><strong>Verificá tus puntos</strong><p>El movimiento aparece en tu historial al instante.</p></div></li>
          </ol>
          <p class="prototype-disclaimer">
            <app-icon [node]="icons.info" [size]="16" /> Intransferible: es personal, presentalo
            junto a tu DNI en el local.
          </p>
        </aside>
      </div>
    }
  `,
})
export class CarnetComponent {
  private readonly auth = inject(AuthService);
  private readonly qrCanvas = viewChild<ElementRef<HTMLCanvasElement>>('qr');
  protected readonly icons = icons;
  readonly socio = this.auth.appUser;
  readonly error = signal('');

  readonly dniEnmascarado = () => enmascararDni(this.socio()?.dni ?? '');

  constructor() {
    afterNextRender(() => this.dibujarQr());
  }

  nivel(tier: Parameters<typeof tierDef>[0]): string {
    return tierDef(tier).nombre;
  }

  desde(fechaIso: string): string {
    return new Date(fechaIso).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  }

  /**
   * Sin try/catch, un fallo de QRCode.toCanvas() (rarísimo, pero real: hay reportes de
   * navegadores viejos con el <canvas> renderizado a medias) quedaba como una promesa
   * rechazada sin capturar — el socio veía el recuadro del QR vacío, sin ningún indicio de
   * qué pasó ni qué hacer, justo la única pantalla pensada para mostrar en caja.
   */
  private async dibujarQr(): Promise<void> {
    const uid = this.socio()?.uid;
    const canvas = this.qrCanvas()?.nativeElement;
    if (!uid || !canvas) return;

    try {
      await QRCode.toCanvas(canvas, `${PREFIJO_QR_CARNET}${uid}`, {
        width: 72,
        margin: 0,
        color: { dark: '#05090e', light: '#ffffff' },
      });
    } catch {
      this.error.set('No pudimos generar tu código QR. Recargá la página o mostrá tu DNI en caja mientras tanto.');
    }
  }
}
