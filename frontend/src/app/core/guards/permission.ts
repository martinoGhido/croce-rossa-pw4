import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission, can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';

/** Lascia entrare solo chi ha il permesso indicato; gli altri tornano alla pagina iniziale. */
export const permissionGuard =
  (permission: Permission): CanActivateFn =>
  () =>
    can(inject(Auth).operator(), permission) || inject(Router).parseUrl('/home');
