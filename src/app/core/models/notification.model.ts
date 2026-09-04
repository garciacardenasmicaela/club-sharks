import { TierId } from './user.model';

export type CampaignStatus = 'borrador' | 'enviada';

/**
 * Envío masivo de correo segmentado por nivel. Vive en la colección `campaigns`.
 *
 * El envío real corre en la Cloud Function `enviarCampana` (Resend): resuelve la
 * audiencia del lado del servidor, manda los correos y deja acá el registro de a quiénes
 * le tocó. Un borrador (`guardarBorrador`) solo queda registrado, sin mandar nada.
 */
export interface Campaign {
  id: string;
  asunto: string;
  cuerpo: string;
  /** Niveles a los que se dirige. Vacío significa todos los socios. */
  tiersDestino: TierId[];
  estado: CampaignStatus;
  /** Cantidad de socios que matchearon el filtro al momento del envío. */
  destinatarios: number;
  /** ISO */
  creadaEn: string;
  /** ISO. Null mientras sea borrador. */
  enviadaEn: string | null;
}

/**
 * Registro de la corrida diaria de cumpleaños. Vive en `birthdayRuns`, con la fecha
 * `YYYY-MM-DD` como id del documento para que no se ejecute dos veces el mismo día.
 */
export interface BirthdayRun {
  /** `YYYY-MM-DD`, también id del documento. */
  fecha: string;
  /** uids de los socios que cumplían años ese día. */
  socios: string[];
  puntosPorSocio: number;
  /** ISO */
  ejecutadaEn: string;
}
