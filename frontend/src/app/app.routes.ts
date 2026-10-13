import { Routes } from '@angular/router';
import { authGuard } from '@core/guards/auth';
import { permissionGuard } from '@core/guards/permission';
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
        canActivate: [permissionGuard('viewWarehouse')],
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
        loadComponent: () => import('@features/settings/settings').then((m) => m.Settings),
      },
      {
        path: 'beneficiari',
        title: 'Beneficiari | Gruppo 4 Croce',
        loadComponent: () =>
          import('@features/beneficiaries/beneficiaries').then((m) => m.Beneficiaries),
      },
      {
        path: 'beneficiari/:documentId',
        title: 'Dettaglio beneficiario | Gruppo 4 Croce',
        loadComponent: () =>
          import('@features/beneficiaries/beneficiaries-detail/beneficiaries-detail').then(
            (m) => m.BeneficiariesDetail,
          ),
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
