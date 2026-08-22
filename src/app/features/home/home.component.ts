import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PESOS_POR_BLOQUE, PUNTOS_POR_BLOQUE, TIERS, MESES_VIGENCIA } from '../../core/config/club-rules';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  styleUrl: './home.component.scss',
  template: `
    <section class="hero">
      <div class="page">
        <h1>Club Sharks</h1>
        <p>
          Sumá puntos en cada compra, subí de nivel y canjeá premios en el local. Ser socio no
          vence nunca.
        </p>
        @if (auth.estaLogueado()) {
          <a class="btn" [routerLink]="auth.esAdmin() ? '/admin' : '/socio'">Ir a mi panel</a>
        } @else {
          <div class="row">
            <a class="btn" routerLink="/registro">Crear mi cuenta</a>
            <a class="btn ghost claro" routerLink="/ingresar">Ya soy socio</a>
          </div>
        }
      </div>
    </section>

    <section class="page">
      <h2>Cómo funciona</h2>
      <div class="grid cols pasos">
        <article class="card">
          <strong>1. Sumás puntos</strong>
          <p class="muted">
            \${{ pesosPorBloque.toLocaleString('es-AR') }} de compra = {{ puntosPorBloque }} puntos.
            Presentás tu DNI o correo en la caja y se acreditan solos.
          </p>
        </article>
        <article class="card">
          <strong>2. Subís de nivel</strong>
          <p class="muted">
            Tu nivel sale de los puntos que acumulaste en los últimos {{ mesesVigencia }} meses, y
            te da un descuento fijo en todas tus compras.
          </p>
        </article>
        <article class="card">
          <strong>3. Canjeás premios</strong>
          <p class="muted">
            Elegís un premio desde tu panel, el sistema te genera un código único y lo presentás
            en la caja.
          </p>
        </article>
      </div>

      <h2 class="titulo-niveles">Los niveles</h2>
      <div class="grid cols">
        @for (tier of tiers; track tier.id) {
          <article class="card nivel">
            <span class="badge" [class]="tier.id">{{ tier.nombre }}</span>
            <strong class="puntos">
              @if (tier.puntosRequeridos === 0) {
                Nivel inicial
              } @else {
                Desde {{ tier.puntosRequeridos.toLocaleString('es-AR') }} pts
              }
            </strong>
            <ul>
              @for (beneficio of tier.beneficios; track beneficio) {
                <li>{{ beneficio }}</li>
              }
            </ul>
          </article>
        }
      </div>

      <p class="muted nota">
        Para mantener o subir de nivel tenés que hacer al menos una compra cada
        {{ mesesVigencia }} meses. Si pasa ese tiempo sin compras, la categoría se reajusta según
        tu consumo reciente, pero nunca dejás de ser socio.
      </p>
    </section>
  `,
})
export class HomeComponent {
  readonly auth = inject(AuthService);
  readonly tiers = TIERS;
  readonly pesosPorBloque = PESOS_POR_BLOQUE;
  readonly puntosPorBloque = PUNTOS_POR_BLOQUE;
  readonly mesesVigencia = MESES_VIGENCIA;
}
