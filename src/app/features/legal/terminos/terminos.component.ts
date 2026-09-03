import { Component } from '@angular/core';
import { aplicarTemaBody } from '../../../core/utils/tema-body';

/**
 * Términos y Condiciones — texto legal fijo, provisto por la clienta (redactado bajo la
 * Ley 25.326 de Protección de Datos Personales y la Ley 24.240 de Defensa del Consumidor).
 * No hay ningún dato dinámico acá: es prosa estática, así que no necesita servicio ni
 * estado propio.
 *
 * tema-portal, mismo motivo que soporte.component.ts/verificar.component.ts: esta pantalla
 * no tiene shell propio, pero usa los tokens/clases reales del rediseño.
 */
@Component({
  selector: 'app-terminos',
  template: `
    <main class="member-main member-shell legal-shell">
      <div class="member-heading panel-heading">
        <div>
          <span class="member-eyebrow">Reglamento del club</span>
          <h1>Términos y Condiciones de Uso</h1>
          <p>Club Sharks, operado por Sharks Tucumán.</p>
        </div>
      </div>

      <div class="surface-card legal-content">
        <h2>1. Aceptación de las Condiciones</h2>
        <p>
          El presente reglamento establece los términos aplicables al programa de fidelización
          Club Sharks, operado por Sharks Tucumán (CUIT 20-213373995), con sede central en San
          Juan 674, San Miguel de Tucumán, provincia de Tucumán, República Argentina. El registro
          y participación en la plataforma atribuye la condición de Socio e implica la aceptación
          plena e incondicional de estas pautas.
        </p>

        <h2>2. Requisitos de Registro y Modificación de Datos</h2>
        <ul>
          <li>La membresía está destinada exclusivamente a personas físicas con residencia en la República Argentina.</li>
          <li>
            Cada participante debe registrarse suministrando información verídica: Nombre,
            Apellido, DNI, Fecha de Nacimiento, Teléfono y Correo Electrónico.
          </li>
          <li>
            Por razones de trazabilidad fiscal y seguridad, los campos Nombre, Apellido y DNI
            quedan bloqueados tras el alta. Cualquier rectificación por error involuntario deberá
            solicitarse formalmente a través del formulario de Soporte de la plataforma.
          </li>
        </ul>

        <h2>3. Mecánica de Puntos y Membresías</h2>
        <ul>
          <li>
            <strong>Generación de Puntos:</strong> Cada compra física o mayorista registrada en
            Sharks Tucumán sumará puntos a razón de $1.000 consumidos = 100 puntos/créditos (o la
            equivalencia vigente comunicada en el portal).
          </li>
          <li>
            <strong>Niveles:</strong> La categoría del socio (Cobre, Silver, Gold, Elite) se
            calcula según las compras acumuladas en los últimos 6 meses continuos. Los descuentos
            asignados a cada nivel aplican según las condiciones comerciales vigentes y no son
            acumulables con otras promociones salvo indicación expresa.
          </li>
          <li>
            <strong>Vigencia y Recálculo:</strong> El estatus de socio no caduca, pero el nivel de
            membresía está sujeto a la actividad de compra periódica evaluada en ventanas
            semestrales.
          </li>
        </ul>

        <h2>4. Canje de Premios y Retiro</h2>
        <ul>
          <li>Los créditos canjeables se consumen al solicitar recompensas del catálogo digital.</li>
          <li>
            Los premios físicos (indumentaria, accesorios deportivos, botellas, gorras, etc.)
            están sujetos a disponibilidad de stock y deberán ser retirados personalmente por el
            titular de la cuenta presentando su DNI o Carnet Digital en cualquiera de las
            sucursales oficiales:
            <ul>
              <li>San Miguel de Tucumán: San Juan 674.</li>
              <li>Yerba Buena: Av. Aconquija 2127.</li>
              <li>Concepción: Dr. Nicolás Avellaneda 73.</li>
            </ul>
          </li>
          <li>Los puntos y créditos son personales, intransferibles y no canjeables por dinero en efectivo.</li>
        </ul>

        <h2>5. Soporte y Canales de Comunicación</h2>
        <p>
          Toda consulta, reclamo sobre acreditación de puntos, gestión de premios o solicitud
          técnica debe canalizarse exclusivamente a través del módulo de Soporte disponible en el
          panel del socio o mediante los canales habilitados en el sitio oficial.
        </p>
      </div>
    </main>
  `,
  styles: [
    `
      .legal-shell {
        max-width: 44rem;
      }
      .legal-content {
        margin-top: 1.75rem;
      }
    `,
  ],
})
export class TerminosComponent {
  constructor() {
    aplicarTemaBody('tema-portal');
  }
}
