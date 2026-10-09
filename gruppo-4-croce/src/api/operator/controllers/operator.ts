/**
 * operator controller
 */

import { factories } from '@strapi/strapi';

const UID = 'api::operator.operator';

export default factories.createCoreController(UID, ({ strapi }) => ({
  async login(ctx) {
    const { identifier, password } = ctx.request.body ?? {};

    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password) {
      return ctx.badRequest('Nome utente e password sono obbligatori');
    }

    const versions = await strapi.db.query(UID).findMany({
      where: { $or: [{ username: identifier }, { email: identifier.toLowerCase() }] },
      populate: { place: true },
    });

    // Solo gli operatori pubblicati possono accedere.
    const operator = versions.find((version) => version.publishedAt);

    // Alla pubblicazione Strapi ri-cifra la password già cifrata, quindi l'hash
    // valido è quello della bozza dello stesso documento.
    const draft = versions.find(
      (version) => !version.publishedAt && version.documentId === operator?.documentId,
    );
    const hash = draft?.password ?? operator?.password;

    const valid =
      !!operator &&
      !!hash &&
      (await strapi.plugin('users-permissions').service('user').validatePassword(password, hash));

    if (!valid) {
      return ctx.unauthorized('Nome utente o password non validi');
    }

    ctx.body = {
      operator: {
        documentId: operator.documentId,
        username: operator.username,
        email: operator.email,
        name: operator.name,
        surname: operator.surname,
        role: operator.role,
        place: operator.place ? { documentId: operator.place.documentId, name: operator.place.name } : null,
      },
    };
  },
}));
