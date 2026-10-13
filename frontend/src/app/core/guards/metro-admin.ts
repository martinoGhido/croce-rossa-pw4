import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '@core/services/auth';

export const metroAdminGuard: CanActivateFn = () => {
  const role = inject(Auth).operator()?.role?.trim().replace(/,+$/, '').trim();
  return role === 'admin-metro' || role === 'super-admin' || role === 'admin-negozio'
    ? true
    : inject(Router).parseUrl('/home');
};