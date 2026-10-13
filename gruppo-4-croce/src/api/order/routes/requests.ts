/**
 * request routes: le richieste dei negozi, cioè gli ordini come li vede la pagina "Richieste".
 */

// L'accesso passa dal token degli operatori, non dai permessi di Strapi.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/requests', handler: 'order.requests', config },
    { method: 'POST', path: '/requests', handler: 'order.createRequest', config },
    { method: 'PUT', path: '/requests/:documentId', handler: 'order.updateRequest', config },
  ],
};
