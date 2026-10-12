/**
 * request routes: le richieste dei negozi, cioè gli ordini come li vede la pagina "Richieste".
 */

// Pubbliche come il login: l'accesso degli operatori non rilascia un token da verificare.
const config = { auth: false as const };

export default {
  routes: [
    { method: 'GET', path: '/requests', handler: 'order.requests', config },
    { method: 'POST', path: '/requests', handler: 'order.createRequest', config },
    { method: 'PUT', path: '/requests/:documentId', handler: 'order.updateRequest', config },
  ],
};
