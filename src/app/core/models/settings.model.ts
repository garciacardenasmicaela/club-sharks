/**
 * Configuración editable del club. Vive en `settings/general` (documento único).
 */
export interface ClubSettings {
  /** Mensaje institucional que ven los socios en su panel. Vacío usa el predeterminado. */
  lema: string;
  /** Puntos de regalo que otorga la corrida de cumpleaños. */
  puntosCumpleanos: number;
  /** ISO */
  actualizadoEn: string;
}

export const LEMA_POR_DEFECTO = 'Bienvenido al Club Sharks. Cada compra suma.';

export const SETTINGS_POR_DEFECTO: ClubSettings = {
  lema: '',
  puntosCumpleanos: 1000,
  actualizadoEn: new Date(0).toISOString(),
};
