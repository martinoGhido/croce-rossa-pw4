/**
 * registry routes: l'anagrafica dei beneficiari come la vede la pagina "Beneficiari".
 */

// L'accesso passa dal token degli operatori, non dai permessi di Strapi.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/beneficiary-registry', handler: 'beneficiary.registry', config },
    { method: 'POST', path: '/beneficiary-registry', handler: 'beneficiary.register', config },
    { method: 'GET', path: '/beneficiary-registry/:documentId', handler: 'beneficiary.show', config },
    { method: 'PUT', path: '/beneficiary-registry/:documentId', handler: 'beneficiary.update', config },
    { method: 'DELETE', path: '/beneficiary-registry/:documentId', handler: 'beneficiary.remove', config },
    {
      method: 'PUT',
      path: '/beneficiary-registry/:documentId/verify',
      handler: 'beneficiary.verify',
      config,
    },
  ],
};
