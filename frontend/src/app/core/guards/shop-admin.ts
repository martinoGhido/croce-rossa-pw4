import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '@core/services/auth';

export const shopAdminGuard: CanActivateFn = () => {
  const role = inject(Auth).operator()?.role?.replace(/,+$/, '').trim();
  return role === 'admin-negozio' ? true : inject(Router).parseUrl('/home');
};
