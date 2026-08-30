import { Component } from '@angular/core';

@Component({
  selector: 'app-footer',
  styleUrl: './footer.component.scss',
  template: `
    <footer>
      <section>
        <strong>Club Sharks v2.0</strong>
        <span>Beneficios para quienes viven el movimiento.</span>
      </section>
      <section>
        <strong>Sucursales</strong>
        <span>Centro · Norte · Costanera</span>
      </section>
      <a href="mailto:soporte@clubsharks.com.ar">¿Necesitás ayuda? Contactar soporte</a>
    </footer>
  `,
})
export class FooterComponent {}
