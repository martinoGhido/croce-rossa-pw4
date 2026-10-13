/**
 * management routes: la dashboard riservata al super admin.
 */

// L'accesso passa dal token degli operatori; il ruolo viene controllato nel controller.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/management/overview', handler: 'management.overview', config },
    { method: 'POST', path: '/management/shops', handler: 'management.createShop', config },
  ],
};
