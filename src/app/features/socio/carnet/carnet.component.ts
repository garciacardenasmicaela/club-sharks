import { Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import * as QRCode from 'qrcode';
import { tierDef } from '../../../core/config/club-rules';
import { AuthService } from '../../../core/services/auth.service';
import { SubNavComponent } from '../../../shared/components/sub-nav/sub-nav.component';
import { SOCIO_LINKS } from '../socio-nav';

/** Prefijo del contenido del QR, para que la caja distinga un carnet de cualquier otro código. */
export const PREFIJO_QR_CARNET = 'SHARKS:';

@Component({
  selector: 'app-carnet',
  imports: [SubNavComponent],
  styleUrl: './carnet.component.scss',
  template: `
    <section class="page angosta">
      <app-sub-nav [links]="links" />

      <h1>Mi carnet</h1>
      <p class="lead">Mostralo en caja para identificarte al instante. Es personal e intransferible.</p>

      @if (socio(); as s) {
        <div class="carnet" [class]="s.tier">
          <div class="carnet-encabezado">
            <span class="marca">CLUB SHARKS</span>
            <span class="badge">{{ nivel(s.tier) }}</span>
          </div>

          <div class="carnet-cuerpo">
            <div class="carnet-datos">
              <strong class="nombre">{{ nombre(s) }}</strong>
              <span class="dni">DNI {{ s.dni }}</span>
              <span class="socio-desde">Socio desde {{ desde(s.creadoEn) }}</span>
            </div>

            <div class="carnet-qr">
              <canvas #qr role="img" aria-label="Código QR de tu carnet, para escanear en caja"></canvas>
            </div>
          </div>

          <p class="carnet-pie">Intransferible. Presentalo junto a tu DNI en el local.</p>
        </div>
      }
    </section>
  `,
})
export class CarnetComponent {
  private readonly auth = inject(AuthService);
  private readonly qrCanvas = viewChild<ElementRef<HTMLCanvasElement>>('qr');

  readonly links = SOCIO_LINKS;
  readonly socio = this.auth.appUser;

  constructor() {
    afterNextRender(() => this.dibujarQr());
  }

  nombre(socio: { nombre: string; apellido: string }): string {
    return `${socio.nombre} ${socio.apellido}`.trim();
  }

  nivel(tier: Parameters<typeof tierDef>[0]): string {
    return tierDef(tier).nombre;
  }

  desde(fechaIso: string): string {
    return new Date(fechaIso).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  }

  private async dibujarQr(): Promise<void> {
    const uid = this.socio()?.uid;
    const canvas = this.qrCanvas()?.nativeElement;
    if (!uid || !canvas) return;

    await QRCode.toCanvas(canvas, `${PREFIJO_QR_CARNET}${uid}`, {
      width: 168,
      margin: 1,
      color: { dark: '#061a2e', light: '#ffffff' },
    });
  }
}
