# Puesta en marcha

Pasos para dejar el sistema funcionando contra el proyecto de Firebase `club-sharks`.

## 1. Habilitar el ingreso por correo

En la consola de Firebase → **Authentication → Sign-in method**, habilitar **Correo
electrónico/contraseña**.

## 2. Desplegar reglas e índices de Firestore

Las reglas de `firestore.rules` son las que impiden que un socio se acredite puntos solo o
se cree una cuenta de administrador. Sin desplegarlas, la base queda abierta.

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

Los índices de `firestore.indexes.json` hacen falta para el historial de movimientos y el
listado de cupones; sin ellos esas consultas fallan.

## 3. Crear el primer administrador

No hay forma de crear un admin desde la aplicación: las reglas obligan a que toda cuenta
nueva nazca como socio. El primero se promueve a mano, una sola vez.

1. Registrarse normalmente desde `/registro`.
2. En la consola de Firebase → **Firestore → colección `users`**, buscar ese documento.
3. Cambiar el campo `role` de `socio` a `admin`.
4. Volver a entrar. Aparece la solapa **Administración** en la barra superior.

Desde ahí, el resto de los admins se pueden promover editando el mismo campo.

## 4. Cargar el catálogo de premios

En **Administración → Premios** hay un botón **Cargar catálogo de ejemplo** que siembra los
premios del pliego. Son provisorios: cuando el dueño defina los definitivos, se editan
desde esa misma pantalla, sin tocar código.

## 5. Ajustar las reglas del programa

Los umbrales de nivel, el descuento de cada uno y la equivalencia de puntos están en
[`src/app/core/config/club-rules.ts`](src/app/core/config/club-rules.ts). Cambiar los
números ahí alcanza para reconfigurar el programa.

Valores actuales, tomados de la sección "Reglas de Club Sharks" del pliego:

| Nivel  | Puntos    | Descuento |
| ------ | --------- | --------- |
| Cobre  | 0         | —         |
| Silver | 20.000    | 5%        |
| Gold   | 60.000    | 10%       |
| Elite  | 150.000   | 15%       |

Acumulación: $1.000 de compra = 100 puntos. Ventana de vigencia: 6 meses.

## Qué falta para estar completo

Todo esto necesita un backend (Cloud Functions con plan Blaze y un proveedor de correo):

- **Código de 6 dígitos.** Hoy la verificación usa el correo nativo de Firebase, que manda
  un enlace en vez de un código. Funciona, pero no es literalmente lo que pide el pliego.
- **Envío real de campañas.** El panel resuelve la audiencia y registra la campaña en
  `campaigns`, pero nadie manda el correo todavía.
- **Cron de cumpleaños.** Los puntos de regalo se acreditan bien, pero la corrida hay que
  dispararla a mano desde **Comunicación**. Debería ser diaria y automática.
- **Canje del lado del servidor.** El descuento de puntos se hace desde el navegador. Las
  reglas de Firestore lo acotan a que el saldo solo pueda bajar, así que no se puede
  inflar, pero lo correcto es que sea una Cloud Function.
- **Recálculo automático de la regla de 6 meses.** Hoy se recalcula al registrar una compra
  y a mano desde **Socios → Recalcular**. Falta la corrida periódica que baje de nivel a
  quien dejó de comprar.
