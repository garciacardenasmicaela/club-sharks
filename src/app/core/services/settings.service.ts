import { Injectable, inject, signal } from '@angular/core';
import { Firestore, doc, getDoc, setDoc } from '@angular/fire/firestore';
import {
  ClubSettings,
  LEMA_POR_DEFECTO,
  SETTINGS_POR_DEFECTO,
} from '../models/settings.model';

/** Configuración del club: el lema dinámico y los puntos de regalo de cumpleaños. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly firestore = inject(Firestore);
  private readonly _settings = signal<ClubSettings>(SETTINGS_POR_DEFECTO);

  readonly settings = this._settings.asReadonly();

  private ref() {
    return doc(this.firestore, 'settings', 'general');
  }

  async cargar(): Promise<ClubSettings> {
    const snap = await getDoc(this.ref());
    const settings = snap.exists() ? (snap.data() as ClubSettings) : SETTINGS_POR_DEFECTO;
    this._settings.set(settings);
    return settings;
  }

  /** El lema listo para mostrar: si el admin lo dejó vacío, cae al predeterminado. */
  lemaVisible(): string {
    return this._settings().lema.trim() || LEMA_POR_DEFECTO;
  }

  async guardar(patch: Partial<Omit<ClubSettings, 'actualizadoEn'>>): Promise<void> {
    const actualizado: ClubSettings = {
      ...this._settings(),
      ...patch,
      actualizadoEn: new Date().toISOString(),
    };
    await setDoc(this.ref(), actualizado, { merge: true });
    this._settings.set(actualizado);
  }
}
