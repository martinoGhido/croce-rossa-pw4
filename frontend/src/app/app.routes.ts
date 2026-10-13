import { Routes } from '@angular/router';
import { authGuard } from '@core/guards/auth';
<<<<<<< HEAD
import { metroAdminGuard } from '@core/guards/metro-admin';
=======
import { permissionGuard } from '@core/guards/permission';
>>>>>>> e731d9a890173c9675290e86714713da2881d5b8
import { shopAdminGuard } from '@core/guards/shop-admin';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: '',
    data: { fullScreen: true },
    canActivate: [authGuard],
    loadComponent: () => import('@layout/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: 'home',
        title: 'Home | Gruppo 4 Croce',
        loadComponent: () => import('@features/home/home').then((m) => m.Home),
      },
      {
        path: 'magazzino',
        title: 'Magazzino | Gruppo 4 Croce',
        loadComponent: () => import('@features/warehouse/warehouse').then((m) => m.Warehouse),
      },
      {
        path: 'ordinazioni',
        title: 'Ordinazioni | Gruppo 4 Croce',
        canActivate: [shopAdminGuard],
        loadComponent: () => import('@features/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'dashboard',
        title: 'Dashboard | Gruppo 4 Croce',
        canActivate: [permissionGuard('viewDashboard')],
        loadComponent: () => import('@features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'personale',
        title: 'Personale | Gruppo 4 Croce',
        canActivate: [permissionGuard('manageStaff')],
        loadComponent: () => import('@features/staff/staff').then((m) => m.Staff),
      },
      {
        path: 'richieste',
        title: 'Richieste | Gruppo 4 Croce',
        canActivate: [permissionGuard('viewRequests')],
        loadComponent: () => import('@features/requests/requests').then((m) => m.Requests),
      },
      {
        path: 'notifiche',
        title: 'Notifiche | Gruppo 4 Croce',
        loadComponent: () =>
          import('@features/notifications/notifications').then((m) => m.Notifications),
      },
      {
        path: 'impostazioni',
        title: 'Impostazioni | Gruppo 4 Croce',
        canActivate: [metroAdminGuard],
        loadComponent: () => import('@features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'beneficiari',
        title: 'Beneficiari | Gruppo 4 Croce',
        loadComponent: () =>
          import('@features/beneficiaries/beneficiaries').then((m) => m.Beneficiaries),
      },
    ],
  },
  {
    path: 'login',
    title: 'Accesso | Gruppo 4 Croce',
    data: { fullScreen: true },
    loadComponent: () => import('@features/login/login').then((m) => m.Login),
  },
  {
    path: '**',
    title: 'Pagina non trovata | Gruppo 4 Croce',
    loadComponent: () => import('@features/not-found/not-found').then((m) => m.NotFound),
  },
];
