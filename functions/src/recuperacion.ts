import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { auth, db } from './admin.js';
import { enviarCorreo, RESEND_API_KEY } from './resend.js';
import { AppUser } from './types.js';

const COOLDOWN_SEGUNDOS = 60;

async function esAdmin(uid: string): Promise<boolean> {
  const snap = await db.collection('users').doc(uid).get();
  return snap.exists && (snap.data() as AppUser).role === 'admin';
}

/**
 * `bienvenida` cambia el mensaje: a un socio recién dado de alta en el local, este es el
 * ÚNICO correo que le llega (ver el comentario largo en auth.service.ts sobre por qué ya
 * no hace falta, además, un código de verificación aparte) — "alguien pidió cambiar tu
 * contraseña" suena a que ya tenía una cuenta y algo raro pasó, no a "che, bienvenido,
 * arrancá por acá". Al que de verdad se olvidó la contraseña (el caso normal de este
 * correo) el mensaje de siempre le sigue llegando igual.
 */
export function plantillaRecuperacion(link: string, bienvenida = false): string {
  const intro = bienvenida
    ? `
      <p>
        Te dimos de alta como socio en el local, con todos tus datos ya cargados. Elegí tu
        contraseña para terminar de activar tu cuenta — no hace falta ningún otro paso.
      </p>
    `
    : `<p>Alguien (esperamos que vos) pidió cambiar la contraseña de tu cuenta en Club Sharks.</p>`;

  return `
    <div style="font-family: system-ui, sans-serif; max-width: 420px; margin: 0 auto;">
      <h1 style="font-size: 20px;">${bienvenida ? '¡Bienvenido a Club Sharks!' : 'Recuperar tu contraseña'} 🦈</h1>
      ${intro}
      <p style="font-size: 0.85em; color: #555;">
        Al menos 6 caracteres, con 1 mayúscula y 1 número.
      </p>
      <p style="text-align: center; margin: 24px 0 8px;">
        <a
          href="${link}"
          style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: bold;"
        >
          ${bienvenida ? 'Elegir mi contraseña' : 'Elegir una contraseña nueva'}
        </a>
      </p>
      <p style="font-size: 0.85em; color: #555;">
        Si el botón no funciona, copiá y pegá este enlace en el navegador:<br />
        <a href="${link}">${link}</a>
      </p>
      ${bienvenida ? '<p style="font-size: 0.85em; color: #555;">Este enlace vence en 1 hora.</p>' : ''}
      ${bienvenida ? '' : '<p>Si vos no lo pediste, ignorá este correo: tu contraseña actual sigue funcionando igual.</p>'}
    </div>
  `;
}

/**
 * Manda el correo de "olvidé mi contraseña" con nuestra propia plantilla por Resend, en vez
 * de `sendPasswordResetEmail` (el correo que arma Firebase Auth por default): el de
 * Firebase no envuelve el enlace en un `<a href>` de verdad, así que en varios clientes de
 * correo (reportado en vivo por la clienta) aparecía como texto plano, sin poder tocarlo.
 *
 * El enlace en sí sigue siendo 100% de Firebase (`generatePasswordResetLink`, del Admin
 * SDK) — misma página de Firebase para elegir la contraseña nueva de siempre, sin ningún
 * código propio nuevo que mantener ahí. Lo único que cambia es CÓMO llega ese enlace al
 * correo del socio.
 *
 * Sin `onCall({ ... })` autenticado a propósito, como `enviarSoporte`: hace falta poder
 * pedirlo sin sesión iniciada, que es exactamente el caso de "me olvidé la contraseña".
 *
 * `bienvenida: true` (solo lo puede pedir un admin, para el alta en caja) cambia el texto
 * del correo a uno de bienvenida en vez del de "alguien pidió cambiar tu contraseña" — ver
 * el comentario de `plantillaRecuperacion`. Sin sesión de admin de por medio, el flag se
 * ignora calladamente: el autoservicio de "olvidé mi contraseña" nunca cambia de texto.
 */
export const enviarRecuperacionPassword = onCall<{ email?: string; bienvenida?: boolean }>(
  { secrets: [RESEND_API_KEY] },
  async (request) => {
    const email = request.data?.email?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpsError('invalid-argument', 'Hace falta un correo válido.');
    }

    const llamadorUid = request.auth?.uid;
    const bienvenida = !!request.data?.bienvenida && !!llamadorUid && (await esAdmin(llamadorUid));

    // Mismo criterio que enviarSoporte: sin uid (no hay sesión todavía) el cooldown se
    // ata al correo normalizado, usado como id de documento.
    const clave = email.replace(/[^a-z0-9._-]/gi, '_');
    const cooldownRef = db.collection('recuperacionRateLimit').doc(clave);
    const anterior = await cooldownRef.get();
    if (anterior.exists) {
      const enviadoEn = new Date(anterior.data()!['enviadoEn']);
      if ((Date.now() - enviadoEn.getTime()) / 1000 < COOLDOWN_SEGUNDOS) {
        throw new HttpsError('resource-exhausted', 'Esperá un momento antes de pedir otro enlace.');
      }
    }

    let link: string;
    try {
      link = await auth.generatePasswordResetLink(email);
    } catch (error) {
      // Mismo mensaje que ya mostraba sendPasswordResetEmail (auth/user-not-found) del
      // lado del cliente: no es un cambio de postura sobre enumeración de cuentas, solo un
      // cambio de CÓMO se manda el correo — no de qué le decimos a quien lo pide.
      if ((error as { code?: string }).code === 'auth/user-not-found') {
        throw new HttpsError('not-found', 'No encontramos una cuenta con ese correo.');
      }
      throw error;
    }

    await cooldownRef.set({ enviadoEn: new Date().toISOString() });

    await enviarCorreo({
      to: email,
      subject: bienvenida ? '¡Bienvenido a Club Sharks! Elegí tu contraseña' : 'Recuperar tu contraseña — Club Sharks',
      html: plantillaRecuperacion(link, bienvenida),
    });

    return { ok: true };
  },
);
