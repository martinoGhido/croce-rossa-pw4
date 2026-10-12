/**
 * desk routes: lo sportello del negozio usato dalla pagina iniziale.
 */

// L'accesso passa dal token degli operatori, non dai permessi di Strapi.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/desk', handler: 'desk.overview', config },
    { method: 'GET', path: '/desk/beneficiaries', handler: 'desk.beneficiaries', config },
    {
      method: 'GET',
      path: '/desk/beneficiaries/:documentId/suggestions',
      handler: 'desk.suggestions',
      config,
    },
    { method: 'POST', path: '/desk/pickups', handler: 'desk.pickup', config },
    { method: 'PUT', path: '/desk/orders/:documentId/receive', handler: 'desk.receive', config },
  ],
};
