/**
 * management controller: la dashboard del super admin, con l'andamento generale
 * e l'apertura di nuovi negozi. Non mostra mai le giacenze dei singoli negozi.
 */

import type { Core } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { createOperator, operatorProblem, readOperator } from '../../../utils/operators';
import { ORDER_STATUSES, canonicalStatus } from '../../../utils/order-status';
import { can, currentOperator, metroPlace, roleOf } from '../../../utils/permissions';

const DEFAULT_WINDOW_DAYS = 30;
const TREND_DAYS = 14;
const SHOP_DAYS = 30;

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);
const daysAgo = (days: number): string => isoDay(new Date(Date.now() - days * 86_400_000));

export default ({ strapi }: { strapi: Core.Strapi }) => {
  const published = (uid: any, params: any = {}): Promise<any[]> =>
    strapi.documents(uid).findMany({ status: 'published', ...params });

  return {
    async overview(ctx: any) {
      const operator = await currentOperator(strapi, ctx);
      if (!can(operator, 'viewDashboard')) return ctx.forbidden('Pagina riservata al super admin');

      const monthStart = `${isoDay(new Date()).slice(0, 7)}-01`;
      const [metro, places, operators, enrolled, verified, pickups, alerts, orders] = await Promise.all([
        metroPlace(strapi),
        strapi.documents('api::place.place').findMany({ sort: 'name', populate: { config: true } }) as Promise<any[]>,
        published('api::operator.operator', { populate: { place: true } }),
        strapi.documents('api::beneficiary.beneficiary').count({ status: 'draft' }),
        strapi.documents('api::beneficiary.beneficiary').count({ status: 'published' }),
        published('api::distribution.distribution', {
          filters: { delivery_date: { $gte: daysAgo(Math.max(SHOP_DAYS, 31)) } },
          populate: { place: true, beneficiary: true },
        }),
        strapi.documents('api::alert.alert').count({
          status: 'published',
          filters: { created_date: { $gte: monthStart } },
        }),
        published('api::order.order', { populate: { status_id: true } }),
      ]);

      // Ritiri al giorno nelle ultime due settimane, giorni senza ritiri compresi.
      const perDay = new Map<string, number>();
      for (let day = TREND_DAYS - 1; day >= 0; day--) perDay.set(daysAgo(day), 0);
      for (const pickup of pickups) {
        if (perDay.has(pickup.delivery_date)) {
          perDay.set(pickup.delivery_date, perDay.get(pickup.delivery_date)! + 1);
        }
      }

      // Per ogni sede: ritiri dell'ultimo mese e persone servite (nuclei contati una volta).
      const since = daysAgo(SHOP_DAYS);
      const perPlace = new Map<string, { pickups: number; families: Map<string, number> }>();
      for (const pickup of pickups) {
        if (!pickup.place || pickup.delivery_date < since) continue;
        const entry = perPlace.get(pickup.place.documentId) ?? { pickups: 0, families: new Map() };
        entry.pickups++;
        if (pickup.beneficiary) {
          entry.families.set(pickup.beneficiary.documentId, pickup.beneficiary.family_size ?? 1);
        }
        perPlace.set(pickup.place.documentId, entry);
      }

      const requests = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
      for (const order of orders) {
        const status = canonicalStatus(order.status_id?.name);
        if (status in requests) requests[status]++;
      }

      ctx.body = {
        totals: {
          shops: places.filter((place) => place.documentId !== metro?.documentId).length,
          staff: operators.length,
          beneficiaries: enrolled,
          pendingBeneficiaries: enrolled - verified,
          pickupsThisMonth: pickups.filter((pickup) => pickup.delivery_date >= monthStart).length,
          alertsThisMonth: alerts,
          openRequests: requests.pending + requests.approved + requests.preparing,
        },
        pickupsByDay: [...perDay].map(([date, count]) => ({ date, count })),
        requests,
        places: places.map((place) => {
          const staff = operators.filter((member) => member.place?.documentId === place.documentId);
          const activity = perPlace.get(place.documentId);
          return {
            documentId: place.documentId,
            name: place.name,
            address: place.addres ?? '',
            metro: place.documentId === metro?.documentId,
            windowDays: place.config?.window_days ?? DEFAULT_WINDOW_DAYS,
            admins: staff.filter((member) => roleOf(member).startsWith('admin')).map(operatorName),
            staff: staff.length,
            pickups: activity?.pickups ?? 0,
            people: [...(activity?.families.values() ?? [])].reduce((sum, size) => sum + size, 0),
          };
        }),
      };
    },

    // Apre un nuovo negozio insieme al suo amministratore: un negozio senza admin non può lavorare.
    async createShop(ctx: any) {
      const operator = await currentOperator(strapi, ctx);
      if (!can(operator, 'viewDashboard')) return ctx.forbidden('Solo il super admin può aprire un negozio');

      const body = ctx.request.body ?? {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      const windowDays = body.windowDays ?? DEFAULT_WINDOW_DAYS;

      if (!name) return ctx.badRequest('Il nome del negozio è obbligatorio');
      if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 365) {
        return ctx.badRequest('I giorni tra due ritiri devono essere un numero tra 1 e 365');
      }
      const places: any[] = await strapi.documents('api::place.place').findMany();
      if (places.some((place) => place.name.trim().toLowerCase() === name.toLowerCase())) {
        return ctx.badRequest('Esiste già una sede con questo nome');
      }

      const admin = readOperator(body.admin);
      const problem = await operatorProblem(strapi, admin);
      if (problem) return ctx.badRequest(`Amministratore del negozio: ${problem}`);

      // I negozi con la stessa finestra di giorni condividono la configurazione.
      const configs = await published('api::config.config', { filters: { window_days: windowDays } });
      const config =
        configs[0] ??
        (await strapi.documents('api::config.config').create({
          data: { window_days: windowDays },
          status: 'published',
        }));

      const place = await strapi.documents('api::place.place').create({
        data: { name, addres: address, config: config.documentId },
      });
      try {
        await createOperator(strapi, admin, 'admin-negozio', place.documentId);
      } catch (error) {
        // Senza il suo admin il negozio resterebbe inutilizzabile: si annulla tutto.
        await strapi.documents('api::place.place').delete({ documentId: place.documentId });
        throw error;
      }

      await notify(strapi, {
        type: 'shop.created',
        category: 'staff',
        tone: 'success',
        title: 'Nuovo negozio aperto',
        message: `${operatorName(operator)} ha aperto ${name} e ne ha affidato la gestione a ${operatorName(admin)}.`,
        places: [place.documentId],
        operator: operator.documentId,
      });

      ctx.status = 201;
      ctx.body = { place: { documentId: place.documentId, name } };
    },
  };
};
