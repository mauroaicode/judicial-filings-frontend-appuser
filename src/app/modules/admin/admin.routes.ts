import { Routes } from '@angular/router';

export default [
  // Dashboard (commented - not deleted, may be needed later)
  // {
  //   path: 'dashboard',
  //   loadChildren: () =>
  //     import('./dashboard/dashboard.routes').then((m) => m.default),
  // },
  // Gestión de Procesos
  {
    path: 'gestion-procesos',
    loadChildren: () =>
      import('./gestion-procesos/gestion-procesos.routes').then((m) => m.default),
  },
  {
    path: 'actuaciones-recientes',
    loadChildren: () =>
      import('./actuaciones-recientes/actuaciones-recientes.routes').then((m) => m.default),
  },
  {
    path: 'palabras-clave',
    loadChildren: () =>
      import('./keywords/keywords.routes').then((m) => m.default),
  },
  {
    path: 'tareas',
    loadChildren: () =>
      import('./tasks/tasks.routes').then((m) => m.default),
  },
  {
    path: 'directorio-despachos',
    loadChildren: () =>
      import('./directorio-despachos/directorio-despachos.routes').then((m) => m.default),
  },
  // Historial de Importaciones (commented - not deleted, may be needed later)
  // {
  //   path: 'historial-importaciones',
  //   loadChildren: () =>
  //     import('./historial-importaciones/historial-importaciones.routes').then((m) => m.default),
  // },
  {
    path: 'historial-importaciones',
    redirectTo: '/gestion-procesos',
    pathMatch: 'prefix',
  },
  {
    path: 'perfil',
    loadChildren: () =>
      import('./profile/profile.routes').then((m) => m.default),
  },
  {
    path: 'config',
    loadChildren: () =>
      import('./config/config.routes').then((m) => m.default),
  },
  // More admin routes will be added here as modules are created
  // Example structure for future modules with role guards:
  // {
  //   path: 'processes',
  //   canActivate: [rolesGuard],
  //   data: {
  //     roles: ['admin', 'magistrate'],
  //   },
  //   loadChildren: () =>
  //     import('./processes/processes.routes').then((m) => m.default),
  // },
  // {
  //   path: 'complainants',
  //   canActivate: [rolesGuard],
  //   data: {
  //     roles: ['admin', 'secretary'],
  //   },
  //   loadChildren: () =>
  //     import('./complainants/complainants.routes').then((m) => m.default),
  // },
] as Routes;

