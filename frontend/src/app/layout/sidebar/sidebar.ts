import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Permission, can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';

interface NavItem {
  label: string;
  icon: string;
  link?: string;
  adminOnly?: boolean;
  /** Se indicato, la voce compare solo a chi ha questo permesso. */
  permission?: Permission;
}

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  private readonly auth = inject(Auth);
  private readonly allItems: NavItem[] = [
    { label: 'Home', icon: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', link: '/home' },
    {
      label: 'Dashboard',
      icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
      link: '/dashboard',
      permission: 'viewDashboard',
    },
    { label: 'Magazzino', icon: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8', link: '/magazzino' },
    { label: 'Ordinazioni', icon: 'M4 5h16v14H4zM8 9h8M8 13h5', link: '/ordinazioni', adminOnly: true },
    {
      label: 'Richieste',
      icon: 'M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h6',
      link: '/richieste',
      permission: 'viewRequests',
    },
    {
      label: 'Beneficiari',
      icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.1a4 4 0 0 1 0 7.8M22 21c0-3-1.5-5-4-5.7',
      link: '/beneficiari',
    },
    {
      label: 'Personale',
      icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
      link: '/personale',
      permission: 'manageStaff',
    },
    { label: 'Notifiche', icon: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', link: '/notifiche' },
  ];
  protected readonly items = computed(() => {
    const role = this.auth.operator()?.role?.replace(/,+$/, '').trim();
    return this.allItems.filter(
      (item) =>
        (!item.adminOnly || role === 'admin-negozio') &&
        (!item.permission || can(this.auth.operator(), item.permission)),
    );
  });
  protected readonly canViewSettings = computed(
    () => {
      const role = this.auth.operator()?.role?.trim().replace(/,+$/, '').trim();
      return role === 'admin-metro' || role === 'super-admin' || role === 'admin-negozio';
    },
  );
}
