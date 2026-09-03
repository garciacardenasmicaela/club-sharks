import { Component } from '@angular/core';
import { aplicarTemaBody } from '../../../core/utils/tema-body';

/**
 * Política de Privacidad — mismo criterio que TerminosComponent: texto legal fijo provisto
 * por la clienta (Ley 25.326 de Protección de Datos Personales), sin nada dinámico.
 */
@Component({
  selector: 'app-privacidad',
  template: `
    <main class="member-main member-shell legal-shell">
      <div class="member-heading panel-heading">
        <div>
          <span class="member-eyebrow">Protección de datos personales</span>
          <h1>Política de Privacidad</h1>
          <p>Club Sharks, operado por Sharks Tucumán.</p>
        </div>
      </div>

      <div class="surface-card legal-content">
        <h2>1. Responsable del Tratamiento</h2>
        <p>
          Los datos personales recabados por Club Sharks son administrados por Sharks Tucumán
          (CUIT 20-213373995), con domicilio legal en San Juan 674, San Miguel de Tucumán,
          Argentina, en estricto cumplimiento de la Ley Nacional de Protección de Datos
          Personales N° 25.326.
        </p>

        <h2>2. Datos Recopilados</h2>
        <p>Para el correcto funcionamiento del ecosistema de beneficios, el sistema procesa:</p>
        <ul>
          <li>Información identificatoria y de contacto: Nombre completo, DNI, teléfono y correo electrónico.</li>
          <li>Fecha de nacimiento (utilizada para la asignación automática de beneficios, promociones y atenciones especiales durante el mes de cumpleaños).</li>
          <li>Historial de compras, puntos acumulados, nivel alcanzado y canjes realizados.</li>
        </ul>

        <h2>3. Finalidad del Uso</h2>
        <p>La recolección de información tiene como únicos fines:</p>
        <ul>
          <li>Validar la identidad del socio en el mostrador de las sucursales comerciales.</li>
          <li>Imputar puntos por operaciones de compra y gestionar la entrega de premios físicos.</li>
          <li>
            Enviar notificaciones transaccionales (códigos de acceso, restablecimiento de clave,
            validación de cuenta) y novedades exclusivas del club.
          </li>
          <li>
            Sharks Tucumán no comercializa, alquila ni comparte bases de datos con terceros no
            relacionados a la operación directa del club.
          </li>
        </ul>

        <h2>4. Seguridad y Confidencialidad</h2>
        <p>
          La información se almacena en entornos en la nube con altos estándares de seguridad y
          cifrado. El acceso administrativo a los perfiles está restringido al personal
          autorizado bajo deber de confidencialidad.
        </p>

        <h2>5. Derechos de Acceso, Rectificación y Supresión (Derechos ARCO)</h2>
        <p>
          El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a
          los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se
          acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso
          3 de la Ley N° 25.326.
        </p>
        <p>
          Para solicitar la actualización, rectificación o eliminación definitiva de sus datos de
          los registros de Club Sharks, el usuario puede enviar su requerimiento mediante el
          formulario oficial de Soporte disponible en el portal.
        </p>
        <p>
          La Agencia de Acceso a la Información Pública, órgano de control de la Ley N° 25.326,
          tiene la atribución de atender las denuncias y reclamos que se interpongan con relación
          al incumplimiento de las normas sobre protección de datos personales.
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
export class PrivacidadComponent {
  constructor() {
    aplicarTemaBody('tema-portal');
  }
}
