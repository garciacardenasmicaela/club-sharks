import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { superAdminGuard } from './core/guards/super-admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { HomeComponent } from './features/home/home.component';
import { AdminShellComponent } from './features/admin/admin-shell/admin-shell.component';
import { PortalShellComponent } from './features/socio/portal-shell/portal-shell.component';

export const routes: Routes = [
  {
    // Sin loadComponent a propósito: es la puerta de entrada del sitio, y perder tiempo
    // en traer su chunk aparte solo suma un parpadeo (navbar/footer viejos un instante
    // mientras carga) antes de mostrar la que sin dudas es la pantalla más visitada.
    path: '',
    component: HomeComponent,
  },
  {
    path: 'soporte',
    loadComponent: () =>
      import('./features/soporte/soporte.component').then((m) => m.SoporteComponent),
  },
  {
    path: 'terminos',
    loadComponent: () =>
      import('./features/legal/terminos/terminos.component').then((m) => m.TerminosComponent),
  },
  {
    path: 'privacidad',
    loadComponent: () =>
      import('./features/legal/privacidad/privacidad.component').then(
        (m) => m.PrivacidadComponent,
      ),
  },
  {
    path: 'verificar',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/verificar/verificar.component').then((m) => m.VerificarComponent),
  },

  {
    // Sin lazy-load: es el shell (header + tabs) de todo el portal, se necesita apenas se
    // entra a cualquier /socio/*.
    path: 'socio',
    canActivate: [authGuard],
    component: PortalShellComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/socio/panel/panel.component').then((m) => m.PanelComponent),
      },
      {
        path: 'premios',
        loadComponent: () =>
          import('./features/socio/premios/premios.component').then((m) => m.PremiosComponent),
      },
      {
        path: 'cupones',
        loadComponent: () =>
          import('./features/socio/cupones/cupones.component').then((m) => m.CuponesComponent),
      },
      {
        path: 'movimientos',
        loadComponent: () =>
          import('./features/socio/movimientos/movimientos.component').then(
            (m) => m.MovimientosComponent,
          ),
      },
      {
        path: 'carnet',
        loadComponent: () =>
          import('./features/socio/carnet/carnet.component').then((m) => m.CarnetComponent),
      },
      {
        path: 'comercios',
        loadComponent: () =>
          import('./features/socio/comercios/comercios.component').then(
            (m) => m.ComerciosComponent,
          ),
      },
      {
        path: 'soporte',
        loadComponent: () =>
          import('./features/socio/soporte-portal/soporte-portal.component').then(
            (m) => m.SoportePortalComponent,
          ),
      },
      {
        path: 'perfil',
        loadComponent: () =>
          import('./features/socio/perfil/perfil.component').then((m) => m.PerfilComponent),
      },
    ],
  },

  {
    path: 'admin',
    canActivate: [adminGuard],
    component: AdminShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'operaciones' },
      {
        path: 'operaciones',
        loadComponent: () =>
          import('./features/admin/operaciones/operaciones.component').then(
            (m) => m.OperacionesComponent,
          ),
      },
      {
        path: 'socios',
        loadComponent: () =>
          import('./features/admin/socios/socios.component').then((m) => m.SociosComponent),
      },
      {
        path: 'premios',
        loadComponent: () =>
          import('./features/admin/premios-admin/premios-admin.component').then(
            (m) => m.PremiosAdminComponent,
          ),
      },
      {
        path: 'comercios',
        loadComponent: () =>
          import('./features/admin/comercios-admin/comercios-admin.component').then(
            (m) => m.ComerciosAdminComponent,
          ),
      },
      {
        path: 'comunicacion',
        loadComponent: () =>
          import('./features/admin/comunicacion/comunicacion.component').then(
            (m) => m.ComunicacionComponent,
          ),
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/admin/dashboard/dashboard.component').then(
            (m) => m.DashboardAdminComponent,
          ),
      },
      {
        path: 'metricas',
        loadComponent: () =>
          import('./features/admin/metricas/metricas.component').then((m) => m.MetricasComponent),
      },
      {
        // Solo el admin de admins: historial de auditoría de cada admin (compras cargadas,
        // ajustes de puntos, altas/bajas y borrados), y desde ahí asignar/desasignar el rol.
        path: 'admins',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./features/admin/admins/admins.component').then((m) => m.AdminsComponent),
      },
      {
        path: 'historial',
        loadComponent: () =>
          import('./features/admin/historial/historial.component').then(
            (m) => m.HistorialComponent,
          ),
      },
      {
        // Mismo componente que /socio/soporte, no una copia: el formulario y el
        // seguimiento de solicitudes no dependen del rol (SoporteService.enviar/
        // misSolicitudes toman la identidad de la sesión actual, sea admin o socio), así
        // que reusarlo tal cual evita tener dos versiones del mismo canal de soporte.
        path: 'soporte',
        loadComponent: () =>
          import('./features/socio/soporte-portal/soporte-portal.component').then(
            (m) => m.SoportePortalComponent,
          ),
      },
    ],
  },

  { path: '**', redirectTo: '' },
];
