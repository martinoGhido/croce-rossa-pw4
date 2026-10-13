/**
 * staff routes: elenco e creazione degli account del personale.
 */

// L'accesso passa dal token degli operatori, non dai permessi di Strapi.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/staff', handler: 'staff.list', config },
    { method: 'POST', path: '/staff', handler: 'staff.create', config },
    { method: 'PUT', path: '/staff/:documentId', handler: 'staff.update', config },
    { method: 'DELETE', path: '/staff/:documentId', handler: 'staff.remove', config },
  ],
};
