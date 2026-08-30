import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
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
      <a routerLink="/soporte">¿Necesitás ayuda? Contactar soporte</a>
    </footer>
  `,
})
export class FooterComponent {}
