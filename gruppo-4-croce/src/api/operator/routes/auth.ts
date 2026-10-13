/**
 * operator auth routes
 */

import type { Core } from '@strapi/strapi';

// Il rate limit usa body.email nella chiave: lo togliamo per non poterlo aggirare.
const dropEmail: Core.MiddlewareHandler = async (ctx, next) => {
  delete ctx.request.body?.email;
  await next();
};

export default {
  routes: [
    {
      method: 'POST',
      path: '/operators/login',
      handler: 'operator.login',
      config: {
        // Pubblica: è l'endpoint con cui si ottiene l'accesso.
        auth: false,
        middlewares: [
          dropEmail,
          { name: 'plugin::users-permissions.rateLimit', config: { max: 20 } },
        ],
      },
    },
    {
      method: 'GET',
      path: '/dashboard',
      handler: 'operator.dashboard',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'GET',
      path: '/warehouse',
      handler: 'operator.warehouse',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'GET',
      path: '/settings',
      handler: 'operator.settings',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'PUT',
      path: '/settings/pickup-window',
      handler: 'operator.updatePickupWindow',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'PUT',
      path: '/settings/profile',
      handler: 'operator.updateSettingsProfile',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'PUT',
      path: '/settings/password',
      handler: 'operator.updateSettingsPassword',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'PUT',
      path: '/settings/operators/:documentId/password',
      handler: 'operator.resetOperatorPassword',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'POST',
      path: '/warehouse/products',
      handler: 'operator.createWarehouseProduct',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'PUT',
      path: '/warehouse/products/:documentId',
      handler: 'operator.updateWarehouseProduct',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'POST',
      path: '/warehouse/products/:documentId/stock',
      handler: 'operator.addWarehouseStock',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'DELETE',
      path: '/warehouse/products/:documentId',
      handler: 'operator.deleteWarehouseProduct',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'GET',
      path: '/shop-orders',
      handler: 'operator.shopOrders',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
    {
      method: 'POST',
      path: '/shop-orders',
      handler: 'operator.createShopOrder',
      config: {
        auth: false,
        middlewares: ['global::operator-auth'],
      },
    },
  ],
};
