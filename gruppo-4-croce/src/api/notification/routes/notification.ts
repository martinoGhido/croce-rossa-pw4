/**
 * notification routes: solo lettura. Le notifiche nascono dalle azioni, non da chiamate dirette.
 */

// L'accesso passa dal token degli operatori, non dai permessi di Strapi.
const config = { auth: false as const, middlewares: ['global::operator-auth'] };

export default {
  routes: [
    { method: 'GET', path: '/notifications', handler: 'notification.list', config },
    { method: 'GET', path: '/notifications/count', handler: 'notification.count', config },
  ],
};
