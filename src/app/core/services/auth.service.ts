import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Auth,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  verifyBeforeUpdateEmail,
} from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { AltaEnCajaData, UserService } from './user.service';

/**
 * Sesión del socio y alta de cuentas.
 *
 * La verificación de identidad usa el código de 6 dígitos que manda la Cloud Function
 * `enviarCodigoVerificacion` por correo (vía Resend), en vez del enlace nativo de Firebase
 * Auth.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly users = inject(UserService);
  private readonly functions = inject(Functions);

  // `equal: () => false` porque `fbUser.reload()` muta el mismo objeto `User` en vez de
  // devolver uno nuevo: sin esto, la comparación por referencia de la señal descarta el
  // `.set()` posterior a un reload (mismo objeto) y `estaVerificado` nunca se recalcula,
  // aunque `emailVerified` sí haya cambiado.
  private readonly _firebaseUser = signal<FirebaseUser | null>(null, { equal: () => false });
  private readonly _appUser = signal<AppUser | null>(null);
  private readonly _cargando = signal(true);

  /** Ficha del socio logueado, o null si no hay sesión. */
  readonly appUser = this._appUser.asReadonly();
  /** True hasta que Firebase resuelve si había sesión guardada. */
  readonly cargando = this._cargando.asReadonly();
  readonly estaLogueado = computed(() => this._appUser() !== null);
  readonly esAdmin = computed(() => this._appUser()?.role === 'admin');
  /** El código de 6 dígitos ya fue confirmado. */
  readonly estaVerificado = computed(() => this._firebaseUser()?.emailVerified === true);

  constructor() {
    // La Cloud Function `verificarCodigo` es la que marca emailVerificado, tanto en Auth
    // como en la ficha; acá solo se lee, nunca se escribe desde el cliente.
    onAuthStateChanged(this.auth, async (fbUser) => {
      this._firebaseUser.set(fbUser);
      this._appUser.set(fbUser ? await this.users.obtener(fbUser.uid) : null);
      this._cargando.set(false);
    });
  }

  /**
   * Registro web: crea la credencial, la ficha, y dispara el código de verificación.
   *
   * Si la ficha falla (por ejemplo, DNI repetido) se borra la credencial recién creada.
   * Si no, quedaría una cuenta de Auth sin ficha, imposible de usar y que además bloquea
   * el correo para un reintento.
   */
  async registrar(datos: RegistroData): Promise<AppUser> {
    const cred = await createUserWithEmailAndPassword(
      this.auth,
      datos.email.trim().toLowerCase(),
      datos.password,
    );

    let ficha: AppUser;
    try {
      ficha = await this.users.crearFicha(cred.user.uid, datos);
    } catch (error) {
      await deleteUser(cred.user).catch(() => undefined);
      throw error;
    }

    // La cuenta y la ficha ya quedaron creadas: si el envío del código falla acá (Resend
    // caído, red del socio), no hay que tirar abajo el registro entero. La pantalla de
    // verificación tiene su propio botón de "reenviar" para intentarlo de nuevo.
    await this.enviarCodigoVerificacion().catch(() => undefined);
    this._appUser.set(ficha);
    return ficha;
  }

  async ingresar(email: string, password: string): Promise<AppUser | null> {
    const cred = await signInWithEmailAndPassword(this.auth, email.trim().toLowerCase(), password);
    const ficha = await this.users.obtener(cred.user.uid);
    this._appUser.set(ficha);
    return ficha;
  }

  async salir(): Promise<void> {
    await signOut(this.auth);
    this._appUser.set(null);
  }

  /** Pide un nuevo código de 6 dígitos por correo, para el propio socio logueado. */
  async enviarCodigoVerificacion(): Promise<void> {
    const fn = httpsCallable<Record<string, never>, { ok: true }>(
      this.functions,
      'enviarCodigoVerificacion',
    );
    await fn({});
  }

  async reenviarVerificacion(): Promise<void> {
    await this.enviarCodigoVerificacion();
  }

  /**
   * Valida el código de 6 dígitos contra la Cloud Function `verificarCodigo`. Si es
   * correcto, Firebase Auth y la ficha ya quedan marcados como verificados del lado del
   * servidor; acá solo se refresca la sesión local para reflejarlo.
   */
  async verificarCodigo(codigo: string): Promise<void> {
    const fn = httpsCallable<{ codigo: string }, { ok: true }>(this.functions, 'verificarCodigo');
    await fn({ codigo });

    const fbUser = this._firebaseUser();
    if (fbUser) {
      await fbUser.reload();
      this._firebaseUser.set(fbUser);
    }
    await this.recargarFicha();
  }

  async recuperarPassword(email: string): Promise<void> {
    await sendPasswordResetEmail(this.auth, email.trim().toLowerCase());
  }

  /**
   * Pide el cambio de correo con verificación previa: Firebase manda un enlace de
   * confirmación a la dirección NUEVA, y recién ahí queda como el correo real de la
   * cuenta — nunca de forma inmediata. Por eso no toca la ficha en Firestore acá: hasta que
   * el socio confirme, `email` en la ficha tiene que seguir siendo el correo con el que
   * inicia sesión hoy, no el pedido.
   */
  async cambiarEmail(nuevoEmail: string): Promise<void> {
    const fbUser = this._firebaseUser();
    if (!fbUser) throw new Error('Necesitás iniciar sesión.');
    await verifyBeforeUpdateEmail(fbUser, nuevoEmail.trim().toLowerCase());
  }

  /** Relee la ficha desde Firestore, para refrescar puntos y nivel tras una operación. */
  async recargarFicha(): Promise<void> {
    const uid = this._firebaseUser()?.uid;
    if (uid) this._appUser.set(await this.users.obtener(uid));
  }

  /**
   * Alta rápida desde caja.
   *
   * Se hace sobre una instancia secundaria de Firebase: `createUserWithEmailAndPassword`
   * deja logueada a la cuenta nueva, y sobre la instancia principal eso expulsaría al
   * operador en plena atención. El socio recibe el código de verificación (pedido con la
   * sesión del operador, que es admin) y un correo para elegir su contraseña.
   */
  async altaEnCaja(datos: AltaEnCajaData): Promise<AppUser> {
    const { initializeApp, deleteApp, getApp } = await import('@angular/fire/app');
    const { getAuth, createUserWithEmailAndPassword: crearEnApp } = await import('@angular/fire/auth');

    const email = datos.email.trim().toLowerCase();
    // Bug real: crypto.randomUUID() es siempre hex en minúscula + guiones — nunca tiene
    // una mayúscula. Con la política de contraseña del proyecto exigiendo al menos una
    // mayúscula, CADA alta en caja fallaba con "auth/password-does-not-meet-requirements"
    // sin excepción. El prefijo fijo garantiza mayúscula+minúscula+dígito sin restarle
    // seguridad real: esta contraseña nunca la ve ni la usa nadie (se pisa enseguida con
    // sendPasswordResetEmail más abajo), toda la entropía real sigue viniendo del UUID.
    const passwordProvisoria = `Aa1${crypto.randomUUID()}`;
    const appSecundaria = initializeApp(getApp().options, `alta-caja-${Date.now()}`);

    try {
      const authSecundaria = getAuth(appSecundaria);
      const cred = await crearEnApp(authSecundaria, email, passwordProvisoria);

      // Mismo motivo que en registrar(): si la ficha falla (DNI repetido, un corte de red
      // justo acá), hay que borrar la credencial recién creada. Sin esto quedaba una cuenta
      // de Auth huérfana con ese correo — cualquier reintento del alta, aunque se corrija el
      // dato que falló, chocaba con "email-already-in-use" hasta que alguien la borrara a
      // mano desde la consola de Firebase.
      let ficha: AppUser;
      try {
        ficha = await this.users.crearFicha(cred.user.uid, datos, { altaEnCaja: true });
      } catch (error) {
        await deleteUser(cred.user).catch(() => undefined);
        throw error;
      }

      await signOut(authSecundaria);

      // La cuenta y la ficha ya quedaron creadas: si alguno de estos dos correos falla acá
      // (Resend caído), no hay que tirar abajo el alta entera — el socio ya está cargado
      // y el operador puede reenviarle el código o el enlace de contraseña más tarde.
      const enviarCodigo = httpsCallable<{ uid: string }, { ok: true }>(
        this.functions,
        'enviarCodigoVerificacion',
      );
      await enviarCodigo({ uid: cred.user.uid }).catch(() => undefined);

      // Sobre la instancia principal, así el enlace vuelve al mismo origen.
      await sendPasswordResetEmail(this.auth, email).catch(() => undefined);
      return ficha;
    } finally {
      await deleteApp(appSecundaria);
    }
  }
}
