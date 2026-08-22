# Puesta en marcha

Pasos para dejar el sistema funcionando contra el proyecto de Firebase `club-sharks`.

## 1. Habilitar el ingreso por correo

En la consola de Firebase → **Authentication → Sign-in method**, habilitar **Correo
electrónico/contraseña**.

## 2. Activar el plan Blaze

Las Cloud Functions (`functions/`) necesitan el plan pay-as-you-go de Firebase. Sin
Blaze no se pueden desplegar. Se activa en la consola de Firebase → **Uso y facturación**.

## 3. Cargar la API key de Resend

El envío de correos (código de verificación, campañas, cumpleaños) usa
[Resend](https://resend.com). Con la cuenta creada y una API key generada:

```bash
cd functions
firebase functions:secrets:set RESEND_API_KEY   # para producción
echo "RESEND_API_KEY=re_..." > .secret.local     # para el emulador local
```

El dominio `clubsharks.com.ar` ya está verificado en Resend (DNS delegado a Cloudflare),
así que se puede mandar correo a cualquier casilla. El remitente por defecto
(`club@clubsharks.com.ar`) se configura en
[`functions/src/resend.ts`](functions/src/resend.ts), o pisando la variable de entorno
`CLUB_SHARKS_REMITENTE`.

## 4. Desplegar reglas, índices y Cloud Functions

```bash
firebase deploy --only firestore:rules,firestore:indexes,functions
```

Las reglas de `firestore.rules` son las que impiden que un socio se acredite puntos solo,
se cree una cuenta de administrador, o falsifique un cupón — la lógica sensible
(canje, verificación, borrado de socios, cierre anual) corre del lado del servidor en
`functions/`, no en el navegador.

## 5. Crear el primer administrador

No hay forma de crear un admin desde la aplicación: las reglas obligan a que toda cuenta
nueva nazca como socio. El primero se promueve a mano, una sola vez.

1. Registrarse normalmente desde `/registro` y verificar el correo con el código de 6
   dígitos.
2. En la consola de Firebase → **Firestore → colección `users`**, buscar ese documento.
3. Cambiar el campo `role` de `socio` a `admin`.
4. Volver a entrar. Aparece la solapa **Administración** en la barra superior.

Desde ahí, el resto de los admins se pueden promover editando el mismo campo, o dándolos
de alta y editándolos desde **Administración → Socios**.

## 6. Cargar catálogos de ejemplo

- **Administración → Premios** → **Cargar catálogo de ejemplo**: siembra los premios
  canjeables por puntos.
- **Administración → Comercios** carga a mano los comercios afiliados (gimnasios, centros
  de nutrición, etc.) — no tiene catálogo de ejemplo, son datos reales del club.
- **Administración → Historial → Cargar 2025 de ejemplo**: carga un año mockeado para ver
  cómo se va a ver el Historial una vez que haya años reales cerrados.

## 7. Ajustar las reglas del programa

Los umbrales de nivel, el descuento de cada uno y la equivalencia de puntos están en
[`src/app/core/config/club-rules.ts`](src/app/core/config/club-rules.ts) (y su espejo en
[`functions/src/config.ts`](functions/src/config.ts), porque las Cloud Functions son un
paquete npm aparte y no pueden importar del código de la app). Cambiar los números en los
dos lugares alcanza para reconfigurar el programa.

Valores actuales, tomados de la sección "Reglas de Club Sharks" del pliego:

| Nivel  | Puntos    | Descuento |
| ------ | --------- | --------- |
| Cobre  | 0         | —         |
| Silver | 20.000    | 5%        |
| Gold   | 60.000    | 10%       |
| Elite  | 150.000   | 15%       |

Acumulación: $1.000 de compra = 100 puntos. Ventana de vigencia: 6 meses. Cupón de
cumpleaños: 20% OFF, vigente el día y dos más.

## Probar en local sin tocar producción

`src/app/app.config.ts` tiene una constante `USAR_EMULADORES` (`false` por defecto). En
`true`, la app habla con los emuladores locales (`firebase emulators:start --only
auth,firestore,functions,pubsub`) en vez del proyecto real. Los emuladores de Firestore y
Pub/Sub necesitan Java; si la máquina no lo tiene instalado, un JDK portátil alcanza (no
hace falta instalarlo a nivel de sistema).

## Qué automatizan las Cloud Functions

Todo esto corre solo, sin intervención manual:

- **Código de 6 dígitos** para verificar la cuenta (`enviarCodigoVerificacion` /
  `verificarCodigo`), por correo vía Resend.
- **Canje de premios** (`canjearPremio`): descuenta puntos, baja stock y emite el cupón en
  una transacción, releyendo todo del lado del servidor.
- **Cumpleaños** (`cumpleanosDiario`): corre todos los días, acredita los puntos de regalo
  y emite el cupón de 20% OFF.
- **Recálculo de nivel** (`recalcularVigenciaDiaria`): corre todos los días, baja de nivel
  a quien dejó de comprar en los últimos 6 meses.
- **Cierre anual** (`cerrarAnio`): corre el 1° de enero, archiva el año que terminó en
  `historialAnual/{año}` para no tener que reescanear todo el histórico de compras cada
  vez que se quiere ver un año anterior.
- **Envío de campañas** (`enviarCampana`) y **borrado de socios** (`eliminarSocio`), a
  demanda desde el panel de administración.
