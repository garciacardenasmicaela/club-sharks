import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Auth,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  verifyBeforeUpdateEmail,
} from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { AppUser, RegistroData } from '../models/user.model';
import { obtenerDeviceId } from '../utils/device-id';
import { AlertService } from './alert.service';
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
  private readonly alerts = inject(AlertService);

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
  /** "Admin de admins": ver el comentario largo en AppUser.superAdmin. */
  readonly esSuperAdmin = computed(() => this._appUser()?.superAdmin === true);
  /** El código de 6 dígitos ya fue confirmado. */
  readonly estaVerificado = computed(() => this._firebaseUser()?.emailVerified === true);

  constructor() {
    // La Cloud Function `verificarCodigo` es la que marca emailVerificado, tanto en Auth
    // como en la ficha; acá solo se lee, nunca se escribe desde el cliente.
    onAuthStateChanged(this.auth, async (fbUser) => {
      this._firebaseUser.set(fbUser);
      this._appUser.set(fbUser ? await this.users.obtener(fbUser.uid) : null);
      this._cargando.set(false);

      // Refresca la última actividad de ESTE dispositivo (si ya estaba registrado, nunca
      // rechaza — solo evita que quede marcado "inactivo" y se libere solo mientras el
      // socio lo sigue usando). Pero si ESTE dispositivo NO está entre los activos (se
      // liberó su lugar por inactividad y mientras tanto se ocuparon los 2 cupos, o
      // directamente nunca pasó por `ingresar()`, ej. un perfil de navegador copiado a
      // otra máquina), el rechazo acá es real: hay que cerrar esta sesión restaurada
      // también, no solo la de un `ingresar()` nuevo — si no, el límite de 2 dispositivos
      // se podría esquivar sin más que mantener la pestaña abierta en vez de volver a
      // loguearse. `resource-exhausted` es justo eso; cualquier otro código (sin conexión
      // al recargar, por ejemplo) no tiene que desloguear a nadie.
      if (fbUser) {
        this.registrarSesionActual().catch(async (error) => {
          if ((error as { code?: string })?.code !== 'functions/resource-exhausted') return;
          await signOut(this.auth);
          this._appUser.set(null);
          this.alerts.error(
            'Cerramos esta sesión porque tu cuenta ya estaba abierta en 2 dispositivos.',
            'Iniciá sesión de nuevo si querés seguir usando este dispositivo.',
          );
        });
      }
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
    // Este dispositivo es, por definición, el primero de una cuenta recién creada — nunca
    // puede chocar contra el límite de 2. Best-effort igual: un fallo acá no tiene que
    // impedir terminar de registrarse.
    await this.registrarSesionActual().catch(() => undefined);
    this._appUser.set(ficha);
    return ficha;
  }

  /**
   * Límite de 2 dispositivos con sesión simultánea (a pedido explícito: bloquear el
   * ingreso de un 3ro, no desloguear el más viejo). `signInWithEmailAndPassword` ya deja
   * autenticado en Firebase Auth ANTES de este chequeo — si `registrarSesion` rechaza acá,
   * hay que deshacer eso con `signOut` para no dejar al socio "medio logueado" (con sesión
   * de Firebase pero sin haber pasado el límite).
   *
   * El chequeo de `ficha.activo` de acá abajo es una red de seguridad, no la barrera
   * principal: `alternarActivoSocio` (del lado del servidor) ya deja la cuenta
   * deshabilitada en Firebase Auth, así que `signInWithEmailAndPassword` la rechaza sola
   * con `auth/user-disabled` antes de llegar siquiera a esta línea. Esto cubre el caso de
   * un socio que ya había quedado con `activo: false` en su ficha ANTES de ese cambio (con
   * el método viejo, que no tocaba Auth) — sin este chequeo, esas cuentas puntuales
   * seguirían pudiendo entrar como si nada.
   */
  async ingresar(email: string, password: string): Promise<AppUser | null> {
    const cred = await signInWithEmailAndPassword(this.auth, email.trim().toLowerCase(), password);

    const ficha = await this.users.obtener(cred.user.uid);
    if (ficha && !ficha.activo) {
      await signOut(this.auth);
      throw new Error(
        'Tu cuenta está temporalmente desactivada. Por favor, comunicate con Club Sharks o con soporte. Muchas gracias.',
      );
    }

    try {
      await this.registrarSesionActual();
    } catch (error) {
      await signOut(this.auth);
      throw error;
    }

    this._appUser.set(ficha);
    return ficha;
  }

  async salir(): Promise<void> {
    // Libera el lugar de este dispositivo ANTES de cerrar sesión: la función necesita la
    // sesión de Firebase Auth todavía activa para saber de quién es. Best-effort — sin
    // conexión, el "Salir" tiene que funcionar igual (ver salir() en portal-shell); el
    // lugar queda ocupado hasta que la limpieza por inactividad lo libere sola.
    await this.cerrarSesionDispositivoActual().catch(() => undefined);
    await signOut(this.auth);
    this._appUser.set(null);
  }

  /** Registra o refresca este navegador como una de las sesiones activas de la cuenta. */
  private async registrarSesionActual(): Promise<void> {
    const fn = httpsCallable<{ deviceId: string }, { ok: true }>(this.functions, 'registrarSesion');
    await fn({ deviceId: obtenerDeviceId() });
  }

  /** Libera el lugar de este navegador entre las sesiones activas de la cuenta. */
  private async cerrarSesionDispositivoActual(): Promise<void> {
    const fn = httpsCallable<{ deviceId: string }, { ok: true }>(this.functions, 'cerrarSesionDispositivo');
    await fn({ deviceId: obtenerDeviceId() });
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

  /**
   * Manda el correo de "olvidé mi contraseña" por la Cloud Function
   * `enviarRecuperacionPassword` (plantilla propia por Resend), no por
   * `sendPasswordResetEmail`: el correo que arma Firebase Auth por default no envuelve el
   * enlace en un `<a href>` de verdad, así que en varios clientes de correo aparecía como
   * texto plano, sin poder tocarlo. El enlace en sí sigue siendo 100% de Firebase — mismo
   * mecanismo, mismo lugar para elegir la contraseña nueva; solo cambia cómo llega.
   */
  async recuperarPassword(email: string): Promise<void> {
    const fn = httpsCallable<{ email: string }, { ok: true }>(this.functions, 'enviarRecuperacionPassword');
    await fn({ email: email.trim().toLowerCase() });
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
   * operador en plena atención.
   *
   * A diferencia de `registrar()` (autorregistro desde la portada), acá el socio NO recibe
   * un código de 6 dígitos: el administrador ya cargó nombre/DNI/teléfono/fecha de
   * nacimiento/correo con la persona ahí adelante, y el único correo que le llega —para
   * elegir su contraseña— ya prueba que controla esa casilla (tiene que abrirlo para poder
   * entrar). Pedirle además un código sería un paso de más para este caso puntual. Si por
   * lo que sea no se pudiera marcar como verificado del lado del servidor (Cloud Functions
   * caída, por ejemplo), cae a mandarle igual el código de siempre como red de seguridad,
   * así el socio nunca queda sin ningún camino para terminar de entrar a su cuenta.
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
    // el correo de "elegir contraseña" de más abajo), toda la entropía real sigue viniendo
    // del UUID.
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

      // La ficha ya quedó creada con emailVerificado:true (ver UserService.crearFicha);
      // esto marca el lado de Firebase Auth, que solo el servidor puede tocar. Si falla,
      // cae a mandarle el código de siempre como red de seguridad — sin esto, un socio con
      // la ficha en true pero Auth todavía en false quedaría viendo la pantalla de "cargá
      // tu código" sin que nadie se lo haya mandado nunca.
      const marcarVerificado = httpsCallable<{ uid: string }, { ok: true }>(
        this.functions,
        'marcarVerificadoAltaEnCaja',
      );
      try {
        await marcarVerificado({ uid: cred.user.uid });
      } catch {
        const enviarCodigo = httpsCallable<{ uid: string }, { ok: true }>(
          this.functions,
          'enviarCodigoVerificacion',
        );
        await enviarCodigo({ uid: cred.user.uid }).catch(() => undefined);
      }

      // La cuenta y la ficha ya quedaron creadas: si este correo falla acá (Resend caído),
      // no hay que tirar abajo el alta entera — el socio ya está cargado y el operador
      // puede reenviarle el enlace de contraseña más tarde.
      const enviarRecuperacion = httpsCallable<{ email: string; bienvenida: boolean }, { ok: true }>(
        this.functions,
        'enviarRecuperacionPassword',
      );
      await enviarRecuperacion({ email, bienvenida: true }).catch(() => undefined);
      return ficha;
    } finally {
      await deleteApp(appSecundaria);
    }
  }
}
