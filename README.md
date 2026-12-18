# Club Sharks

**🇪🇸 Español** · [🇬🇧 English](#-english)

Club de membresía para **Sharks**, cadena de ropa deportiva de Tucumán con tres sucursales. Los clientes se hacen socios, suman puntos con cada compra, suben de nivel y canjean premios. El local carga los puntos y gestiona a los socios desde un panel propio.

> Proyecto real en producción: [clubsharks.com.ar](https://clubsharks.com.ar). Diseñado y desarrollado por [Micaela García Cárdenas](https://github.com/garciacardenasmicaela) · [Portfolio](https://garciacardenasmicaela.github.io)

| Inicio | Niveles | En el celular |
| --- | --- | --- |
| ![Inicio de Club Sharks](https://garciacardenasmicaela.github.io/proyectos/club-sharks/1-inicio.webp) | ![Niveles de membresía](https://garciacardenasmicaela.github.io/proyectos/club-sharks/2-niveles.webp) | ![Club Sharks en el celular](https://garciacardenasmicaela.github.io/proyectos/club-sharks/3-celular.webp) |

**Tecnologías:** Angular 22 (SSR) · TypeScript · Firebase (Auth, Firestore, Storage, Cloud Functions) · Resend · GSAP

## Qué hace

- Registro de socios con verificación por correo y credencial digital con código QR.
- Carga de puntos en el local con DNI o escaneando el QR.
- Cuatro niveles (Cobre, Silver, Gold y Elite) con beneficios propios.
- Catálogo de premios y canjes con cupones.
- Panel de gestión: socios con búsqueda y paginado, campañas por correo, saludos de cumpleaños y soporte técnico.
- La lógica sensible (canjes, verificación, borrado de socios, cierre anual) corre en Cloud Functions, y las reglas de Firestore impiden que un socio se acredite puntos o falsifique un cupón.

## Puesta en marcha

```bash
npm install
npm start          # http://localhost:4200
```

La configuración de Firebase (ingreso por correo, plan Blaze, API key de Resend y despliegue de reglas y funciones) está en [SETUP.md](SETUP.md).

## Estructura

```
src/app/
  core/        Servicios, guards, modelos y utilidades
  features/    home, auth, socio, admin, soporte, legal
  shared/      Componentes reutilizables
functions/src/ Cloud Functions (puntos, canjes, verificación, campañas, cumpleaños) con sus tests
firestore.rules · storage.rules
```

---

## 🇬🇧 English

[🇪🇸 Español](#readme) · **🇬🇧 English**

Membership club for **Sharks**, a sportswear chain in Tucumán with three stores. Customers sign up as members, earn points with every purchase, level up and redeem rewards. Store staff add points and manage members from their own panel.

> Real project, live in production: [clubsharks.com.ar](https://clubsharks.com.ar). Designed and developed by [Micaela García Cárdenas](https://github.com/garciacardenasmicaela) · [Portfolio](https://garciacardenasmicaela.github.io)

**Tech stack:** Angular 22 (SSR) · TypeScript · Firebase (Auth, Firestore, Storage, Cloud Functions) · Resend · GSAP

### Features

- Member sign-up with email verification and a digital membership card with a QR code.
- Points added in store by national ID (DNI) or by scanning the QR code.
- Four levels (Copper, Silver, Gold and Elite), each with its own benefits.
- Rewards catalog and redemptions with coupons.
- Admin panel: members with search and pagination, email campaigns, birthday greetings and tech support.
- Sensitive logic (redemptions, verification, member deletion, yearly closing) runs in Cloud Functions, and Firestore rules prevent a member from adding points to themselves or forging a coupon.

### Getting started

```bash
npm install
npm start          # http://localhost:4200
```

Firebase setup (email sign-in, Blaze plan, Resend API key, and deploying rules and functions) is described in [SETUP.md](SETUP.md).

### Project structure

```
src/app/
  core/        Services, guards, models and utilities
  features/    home, auth, socio (member), admin, soporte (support), legal
  shared/      Reusable components
functions/src/ Cloud Functions (points, redemptions, verification, campaigns, birthdays) with their tests
firestore.rules · storage.rules
```
