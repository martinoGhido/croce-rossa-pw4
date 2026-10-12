/**
 * notification controller: il registro delle azioni come lo vede la pagina "Notifiche".
 * Le notifiche vengono scritte da `utils/notify` nei punti in cui avvengono le azioni.
 */

import type { Core } from '@strapi/strapi';
import { operatorName } from '../../../utils/notify';

const UID = 'api::notification.notification';
const PAGE_SIZE = 200;

// I valori dell'enum dei ruoli hanno una virgola finale: la togliamo prima di confrontarli.
const isSuperAdmin = (operator: any): boolean =>
  (operator?.role ?? '').replace(/,+$/, '').trim() === 'super-admin';

export default ({ strapi }: { strapi: Core.Strapi }) => {
  // Il super admin vede tutto; gli altri solo ciò che riguarda la propria sede.
  // `null` significa che l'operatore non ha una sede e quindi nessuna notifica.
  const visibleTo = async (ctx: any): Promise<Record<string, unknown> | null> => {
    const operator: any = await strapi.documents('api::operator.operator').findOne({
      documentId: ctx.state.operatorDocumentId,
      status: 'published',
      populate: { place: true },
    });
    if (isSuperAdmin(operator)) return {};
    return operator?.place ? { places: { documentId: operator.place.documentId } } : null;
  };

  return {
    async list(ctx: any) {
      const filters = await visibleTo(ctx);
      const rows: any[] = filters
        ? await strapi.documents(UID).findMany({
            filters,
            sort: 'createdAt:desc',
            limit: PAGE_SIZE,
            populate: { places: true, operator: true },
          })
        : [];

      ctx.body = {
        notifications: rows.map((row) => ({
          documentId: row.documentId,
          type: row.type,
          category: row.category,
          tone: row.tone ?? 'info',
          title: row.title,
          message: row.message ?? '',
          createdAt: row.createdAt,
          operator: row.operator ? operatorName(row.operator) : null,
          places: (row.places ?? []).map((place: any) => place.name),
        })),
      };
    },

    // Quante notifiche sono arrivate dopo l'istante indicato: serve al punto rosso della campanella.
    async count(ctx: any) {
      const since = Date.parse(String(ctx.query.since ?? ''));
      const filters = await visibleTo(ctx);
      ctx.body = {
        count: filters
          ? await strapi.documents(UID).count({
              filters: {
                ...filters,
                ...(Number.isNaN(since) ? {} : { createdAt: { $gt: new Date(since).toISOString() } }),
              },
            })
          : 0,
      };
    },
  };
};
