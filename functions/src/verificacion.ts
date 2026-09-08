import { randomInt } from 'node:crypto';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db } from './admin.js';
import { enviarCorreo, RESEND_API_KEY } from './resend.js';
import { AppUser } from './types.js';

const VIGENCIA_MINUTOS = 15;
const INTENTOS_MAXIMOS = 5;
const COOLDOWN_SEGUNDOS = 45;

function generarCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * `altaEnCaja` cambia el mensaje: a un socio dado de alta en el local (no autorregistrado)
 * este código le llega SIN tener la página abierta y SIN contraseña todavía (esa la elige
 * con el otro correo que le mandamos aparte) — sin la aclaración y el link, tardaba el
 * triple en darse cuenta de qué hacer con el código. A quien se registró solo no hace
 * falta: ya está en /verificar esperándolo en la misma pestaña donde se registró.
 *
 * El botón apunta directo a /verificar, no a la portada: esa ruta pide sesión iniciada
 * (authGuard), así que sin sesión todavía abre el modal de acceso y, apenas inicia sesión
 * con la contraseña que ya eligió, lo manda derecho de vuelta a /verificar — nunca pasa por
 * la portada ni por el formulario de registro. Antes el botón mandaba a la portada pelada:
 * desde ahí no había ninguna pista de qué tocar, y quien no encontraba "Ingresar" corría el
 * riesgo real de tocar "Registrarme" y reintentar TODO el alta que el administrador ya
 * había cargado (con los mismos DNI/correo, así que fallaba con "ya está registrado").
 */
export function plantillaCodigo(nombre: string, codigo: string, altaEnCaja: boolean): string {
  const aviso = altaEnCaja
    ? `
      <p>
        Te dimos de alta como socio en el local, con todos tus datos ya cargados — no hace
        falta que te registres de nuevo. Junto con este te mandamos otro correo para que
        elijas tu contraseña; usalo primero si todavía no la elegiste.
      </p>
      <p>Después iniciá sesión con ese correo y esa contraseña, y cargá este código para terminar de verificar tu cuenta:</p>
    `
    : `<p>Tu código para verificar tu cuenta en Club Sharks es:</p>`;

  const boton = altaEnCaja
    ? `
      <p style="text-align: center; margin: 24px 0 8px;">
        <a
          href="https://clubsharks.com.ar/verificar"
          style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: bold;"
        >
          Iniciar sesión y cargar el código
        </a>
      </p>
    `
    : '';

  return `
    <div style="font-family: system-ui, sans-serif; max-width: 420px; margin: 0 auto;">
      <h1 style="font-size: 20px;">Hola${nombre ? `, ${nombre}` : ''} 🦈</h1>
      ${aviso}
      <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; text-align: center;">${codigo}</p>
      <p>Vence en ${VIGENCIA_MINUTOS} minutos. Si vos no lo pediste, ignorá este correo.</p>
      ${boton}
    </div>
  `;
}

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/**
 * Genera y envía por correo el código de 6 dígitos que pide el pliego, en reemplazo del
 * enlace nativo de Firebase Auth.
 *
 * Sin `data.uid` manda el código al propio llamador (registro, "reenviar" desde
 * /verificar). Con `data.uid` es un admin reenviándoselo a un socio dado de alta en caja.
 */
export const enviarCodigoVerificacion = onCall<{ uid?: string }>(
  { secrets: [RESEND_API_KEY] },
  async (request) => {
    const llamadorUid = request.auth?.uid;
    if (!llamadorUid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');

    let targetUid = llamadorUid;
    if (request.data?.uid && request.data.uid !== llamadorUid) {
      if (!(await esAdmin(llamadorUid))) {
        throw new HttpsError('permission-denied', 'Solo un administrador puede reenviar el código de otro socio.');
      }
      targetUid = request.data.uid;
    }

    const userSnap = await db.collection('users').doc(targetUid).get();
    if (!userSnap.exists) throw new HttpsError('not-found', 'No se encontró la ficha del socio.');
    const socio = userSnap.data() as AppUser;

    const codigoRef = db.collection('emailCodes').doc(targetUid);
    const actual = await codigoRef.get();
    if (actual.exists) {
      const enviadoEn = new Date(actual.data()!['enviadoEn']);
      const segundosDesdeUltimoEnvio = (Date.now() - enviadoEn.getTime()) / 1000;
      if (segundosDesdeUltimoEnvio < COOLDOWN_SEGUNDOS) {
        throw new HttpsError('resource-exhausted', 'Esperá un momento antes de pedir otro código.');
      }
    }

    const codigo = generarCodigo();
    const ahora = new Date();
    const expiraEn = new Date(ahora.getTime() + VIGENCIA_MINUTOS * 60_000);

    await codigoRef.set({
      codigo,
      intentos: 0,
      enviadoEn: ahora.toISOString(),
      expiraEn: expiraEn.toISOString(),
    });

    await enviarCorreo({
      to: socio.email,
      subject: 'Tu código de verificación — Club Sharks',
      html: plantillaCodigo(socio.nombre, codigo, socio.altaEnCaja),
    });

    return { ok: true };
  },
);

/** Valida el código de 6 dígitos y marca al socio como verificado, en Auth y en su ficha. */
export const verificarCodigo = onCall<{ codigo: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');

  const codigoIngresado = (request.data?.codigo ?? '').trim();
  if (!/^\d{6}$/.test(codigoIngresado)) {
    throw new HttpsError('invalid-argument', 'El código tiene que tener 6 dígitos.');
  }

  const ref = db.collection('emailCodes').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'No pediste un código o ya venció. Pedí uno nuevo.');
  }

  const datos = snap.data()!;
  if (new Date(datos['expiraEn']) < new Date()) {
    await ref.delete();
    throw new HttpsError('deadline-exceeded', 'El código venció. Pedí uno nuevo.');
  }

  if (datos['intentos'] >= INTENTOS_MAXIMOS) {
    await ref.delete();
    throw new HttpsError('resource-exhausted', 'Demasiados intentos. Pedí un código nuevo.');
  }

  if (datos['codigo'] !== codigoIngresado) {
    await ref.update({ intentos: (datos['intentos'] as number) + 1 });
    throw new HttpsError('invalid-argument', 'Código incorrecto.');
  }

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    await ref.delete();
    throw new HttpsError('not-found', 'No se encontró la ficha del socio. Registrate de nuevo.');
  }

  await ref.delete();
  await auth.updateUser(uid, { emailVerified: true });
  await userRef.update({ emailVerificado: true });

  return { ok: true };
});

/**
 * Marca a un socio dado de alta en caja como verificado, SIN código de por medio.
 *
 * A pedido: pedirle a alguien que el administrador ya cargó en persona (nombre, DNI,
 * teléfono, fecha de nacimiento, correo — todo tipeado con la persona ahí adelante) que
 * ADEMÁS escriba un código de 6 dígitos es un paso de más. El correo para elegir su
 * contraseña (el único que le llega ahora, ver auth.service.ts) ya prueba que controla esa
 * casilla — necesita abrirlo para poner la contraseña — así que no hace falta una prueba
 * aparte. Nada de esto toca el registro público: quien se anota solo desde la portada
 * sigue necesitando el código, porque ahí sí el correo lo tipeó la propia persona sin que
 * nadie lo confirme en el momento.
 */
export const marcarVerificadoAltaEnCaja = onCall<{ uid?: string }>(async (request) => {
  const llamadorUid = request.auth?.uid;
  if (!llamadorUid) throw new HttpsError('unauthenticated', 'Necesitás iniciar sesión.');
  if (!(await esAdmin(llamadorUid))) {
    throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
  }

  const uid = request.data?.uid;
  if (!uid) throw new HttpsError('invalid-argument', 'Falta el uid del socio.');

  await auth.updateUser(uid, { emailVerified: true });

  return { ok: true };
});
