/**
 * order controller
 */

import { factories } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { can, currentOperator } from '../../../utils/permissions';

const UID = 'api::order.order';

const MODES = ['delivered', 'withdrawn'];

// Stati raggiungibili da ogni stato: una richiesta decisa non torna indietro.
const TRANSITIONS: Record<string, string[]> = {
  pending: ['approved', 'rejected'],
  approved: ['preparing'],
  preparing: ['delivered'],
};

const STATUS_ALIASES: Record<string, string> = {
  'in attesa': 'pending',
  approvato: 'approved',
  approvata: 'approved',
  'in preparazione': 'preparing',
  completato: 'delivered',
  completata: 'delivered',
  consegnato: 'delivered',
  consegnata: 'delivered',
  rifiutato: 'rejected',
  rifiutata: 'rejected',
};

const fullName = (operator: any): string | null =>
  operator ? [operator.name, operator.surname].filter(Boolean).join(' ') || operator.username : null;
const today = (): string => new Date().toISOString().slice(0, 10);
const isQuantity = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1;

// Stati in cui Metro può ancora cambiare i pezzi: la merce non è ancora arrivata al negozio.
const EDITABLE = ['pending', 'approved', 'preparing'];
const MAX_REASON = 500;

const ORDER_POPULATE = {
  products: true,
  place: true,
  operator: true,
  status_id: true,
  decided_by: true,
} as const;

export default factories.createCoreController(UID, ({ strapi }) => {
  const published = (uid: any, params: any = {}): Promise<any[]> =>
    strapi.documents(uid).findMany({ status: 'published', ...params });

  const findPublished = async (uid: any, documentId: unknown, populate?: any): Promise<any> =>
    typeof documentId === 'string' && documentId
      ? strapi.documents(uid).findOne({ documentId, status: 'published', populate })
      : null;

  const canonicalStatus = (status: unknown): string => {
    if (typeof status !== 'string' || !status.trim()) return 'pending';
    const normalized = status.trim().toLocaleLowerCase('it');
    return STATUS_ALIASES[normalized] ?? normalized;
  };

  const findOrCreateStatus = async (name: string): Promise<any> => {
    const statuses = await published('api::status.status');
    const existing = statuses.find((status) => canonicalStatus(status.name) === name);
    return existing ?? strapi.documents('api::status.status').create({
      data: { name },
      status: 'published',
    });
  };

  // Il magazzino centrale è la sede degli operatori admin-croce rossa.
  const metroPlace = async (): Promise<any> => {
    const admins = await published('api::operator.operator', {
      filters: { role: { $startsWith: 'admin-croce rossa' } },
      populate: { place: true },
    });
    return admins.find((admin) => admin.place)?.place ?? null;
  };

  const storagesOf = (place: any): Promise<any[]> =>
    published('api::storage.storage', {
      filters: { place: { documentId: place.documentId } },
      populate: { product: true },
    });

  // Giacenza in Metro per prodotto.
  const metroStock = async (metro: any): Promise<Map<string, number>> => {
    const stock = new Map<string, number>();
    for (const storage of metro ? await storagesOf(metro) : []) {
      if (storage.product) {
        const id = storage.product.documentId;
        stock.set(id, (stock.get(id) ?? 0) + storage.quantity);
      }
    }
    return stock;
  };

  // Il numero della richiesta segue l'ordine di creazione. Si calcola sulle bozze perché
  // la loro data di creazione non cambia quando la richiesta viene ripubblicata.
  const requestCodes = async (): Promise<Map<string, string>> => {
    const drafts: any[] = await strapi.documents(UID).findMany({
      status: 'draft',
      fields: ['creation_date', 'createdAt'],
    });
    const key = (order: any) => `${order.creation_date ?? ''} ${order.createdAt}`;
    drafts.sort((a, b) => key(a).localeCompare(key(b)));
    return new Map(
      drafts.map((order, index) => [order.documentId, `RIC-${String(index + 1).padStart(4, '0')}`]),
    );
  };

  // Un negozio non ha un massimo di pezzi richiedibili: decide Metro se ridurli.
  const toProduct = (product: any, stock: Map<string, number>) => ({
    documentId: product.documentId,
    name: product.name,
    stock: stock.get(product.documentId) ?? 0,
  });

  const toRequest = (order: any, code: string | undefined, stock: Map<string, number>) => {
    const status = canonicalStatus(order.status_id?.name);
    const decided = status !== 'pending';
    return {
      documentId: order.documentId,
      code: code ?? order.documentId,
      createdDate: order.creation_date,
      quantity: order.quantity,
      mode: order.mode,
      status,
      shop: order.place ? { documentId: order.place.documentId, name: order.place.name } : null,
      operator: fullName(order.operator),
      decidedBy: decided ? fullName(order.decided_by) : null,
      decidedDate: decided ? order.decidet_at : null,
      products: (order.products ?? []).map((product: any) => toProduct(product, stock)),
    };
  };

  const loadRequest = async (documentId: string) => {
    const [order, codes, stock] = await Promise.all([
      findPublished(UID, documentId, ORDER_POPULATE),
      requestCodes(),
      metroPlace().then(metroStock),
    ]);
    return toRequest(order, codes.get(documentId), stock);
  };

  // Sposta la merce consegnata dalla giacenza di Metro a quella del negozio.
  const moveStock = async (order: any, metro: any) => {
    const [fromMetro, inShop] = await Promise.all([storagesOf(metro), storagesOf(order.place)]);
    const storageOf = (storages: any[], product: any) =>
      storages.find((storage) => storage.product?.documentId === product.documentId);

    for (const product of order.products) {
      const source = storageOf(fromMetro, product);
      const target = storageOf(inShop, product);
      await strapi.documents('api::storage.storage').update({
        documentId: source.documentId,
        data: { quantity: source.quantity - order.quantity },
        status: 'published',
      });
      if (target) {
        await strapi.documents('api::storage.storage').update({
          documentId: target.documentId,
          data: { quantity: target.quantity + order.quantity },
          status: 'published',
        });
      } else {
        await strapi.documents('api::storage.storage').create({
          data: {
            quantity: order.quantity,
            product: product.documentId,
            place: order.place.documentId,
          },
          status: 'published',
        });
      }
    }
  };

  return {
    // Tutto ciò che serve alla pagina delle richieste, in una sola chiamata.
    async requests(ctx) {
      const viewer = await currentOperator(strapi, ctx);
      if (!can(viewer, 'viewRequests')) {
        return ctx.forbidden('Non hai accesso alle richieste');
      }
      // Chi gestisce Metro vede le richieste di tutti i negozi, l'admin di un negozio solo le proprie.
      const own = can(viewer, 'manageRequests')
        ? {}
        : { filters: { place: { documentId: viewer.place?.documentId ?? '' } } };

      const metro = await metroPlace();
      const [orders, codes, stock, places, products, distributions] = await Promise.all([
        published(UID, { populate: ORDER_POPULATE, ...own }),
        requestCodes(),
        metroStock(metro),
        strapi.documents('api::place.place').findMany({ sort: 'name' }) as Promise<any[]>,
        published('api::product.product', {
          sort: 'name',
          populate: { order: true },
        }),
        published('api::distribution.distribution', { populate: { beneficiary: true, place: true } }),
      ]);

      // Persone assistite da un negozio: i nuclei dei beneficiari che vi hanno ritirato un pacco.
      const families = new Map<string, Map<string, number>>();
      for (const { place, beneficiary } of distributions) {
        if (place && beneficiary) {
          const members = families.get(place.documentId) ?? new Map<string, number>();
          members.set(beneficiary.documentId, beneficiary.family_size ?? 1);
          families.set(place.documentId, members);
        }
      }
      const peopleOf = (place: any) =>
        [...(families.get(place.documentId)?.values() ?? [])].reduce((sum, size) => sum + size, 0);

      ctx.body = {
        requests: orders
          .map((order) => toRequest(order, codes.get(order.documentId), stock))
          .sort((a, b) => b.code.localeCompare(a.code)),
        shops: places
          .filter((place) => place.documentId !== metro?.documentId)
          .map((place) => ({
            documentId: place.documentId,
            name: place.name,
            people: peopleOf(place),
          })),
        // Un prodotto può stare in una sola richiesta: si possono chiedere solo quelli liberi.
        products: products
          .filter((product) => !product.order)
          .map((product) => toProduct(product, stock)),
      };
    },

    async createRequest(ctx) {
      const { product, quantity, mode } = ctx.request.body ?? {};

      // La richiesta parte sempre dal negozio di chi la manda.
      const author = await currentOperator(strapi, ctx);
      if (!can(author, 'createRequests')) {
        return ctx.forbidden('Solo gli amministratori dei negozi possono mandare richieste a Metro');
      }
      const shop = author.place;
      if (!shop) return ctx.badRequest('Il tuo profilo non è associato a un negozio');

      if (!isQuantity(quantity)) {
        return ctx.badRequest('La quantità deve essere un numero intero maggiore di zero');
      }
      if (!MODES.includes(mode)) {
        return ctx.badRequest('Modalità non valida');
      }

      const requested = await findPublished('api::product.product', product, { order: true });
      if (!requested) return ctx.badRequest('Prodotto non trovato');
      if (requested.order) return ctx.badRequest('Il prodotto è già presente in un\'altra richiesta');
      const pending = await findOrCreateStatus('pending');

      const created = await strapi.documents(UID).create({
        data: {
          quantity,
          mode,
          creation_date: today(),
          // decidet_at è obbligatorio: finché la richiesta è in attesa coincide con la creazione.
          decidet_at: today(),
          place: shop.documentId,
          operator: author.documentId,
          status_id: pending.documentId,
          products: [requested.documentId],
        },
        status: 'published',
      });

      await notify(strapi, {
        type: 'request.created',
        category: 'requests',
        title: 'Nuova richiesta a Metro',
        message: `${operatorName(author)} ha richiesto ${quantity} pezzi di ${requested.name} per ${shop.name}.`,
        places: [shop.documentId],
        metro: true,
        operator: author.documentId,
      });

      ctx.status = 201;
      ctx.body = { request: await loadRequest(created.documentId) };
    },

    // Cambia la quantità di una richiesta non ancora consegnata e/o la porta allo stato successivo.
    async updateRequest(ctx) {
      const { documentId } = ctx.params;
      const { status, quantity, reason } = ctx.request.body ?? {};

      const [order, author] = await Promise.all([
        findPublished(UID, documentId, ORDER_POPULATE),
        currentOperator(strapi, ctx),
      ]);

      if (!can(author, 'manageRequests')) {
        return ctx.forbidden('Solo gli amministratori di Metro possono gestire le richieste');
      }
      if (!order) return ctx.notFound('Richiesta non trovata');

      const current = canonicalStatus(order.status_id?.name);
      const data: Record<string, unknown> = {};

      if (reason !== undefined && typeof reason !== 'string') {
        return ctx.badRequest('La motivazione non è valida');
      }
      const note = (reason ?? '').trim();
      if (note.length > MAX_REASON) {
        return ctx.badRequest(`La motivazione può avere al massimo ${MAX_REASON} caratteri`);
      }

      if (quantity !== undefined && quantity !== order.quantity) {
        if (!isQuantity(quantity)) {
          return ctx.badRequest('La quantità deve essere un numero intero maggiore di zero');
        }
        if (!EDITABLE.includes(current)) {
          return ctx.badRequest('La quantità non si può più modificare: la richiesta è chiusa');
        }
        data.quantity = quantity;
      }
      const previousQuantity = order.quantity;
      // Una consegna nello stesso salvataggio deve spostare i pezzi nuovi, non quelli vecchi.
      if (data.quantity !== undefined) order.quantity = data.quantity;

      if (status !== undefined) {
        if (!TRANSITIONS[current]?.includes(status)) {
          return ctx.badRequest('Cambio di stato non consentito');
        }
        const next = await findOrCreateStatus(status);
        data.status_id = next.documentId;

        if (current === 'pending') {
          data.decided_by = author.documentId;
          data.decidet_at = today();
        }

        if (status === 'delivered' && order.place) {
          const metro = await metroPlace();
          if (metro) {
            const stock = await metroStock(metro);
            const missing = order.products.find(
              (product: any) => (stock.get(product.documentId) ?? 0) < order.quantity,
            );
            if (missing) {
              return ctx.badRequest(`Giacenza insufficiente in Metro per ${missing.name}`);
            }
            await moveStock(order, metro);
          }
        }
      }

      if (Object.keys(data).length) {
        await strapi.documents(UID).update({ documentId, data, status: 'published' });
      }

      const subject = `la richiesta di ${order.products?.[0]?.name ?? 'merce'} per ${order.place?.name ?? 'un negozio'}`;
      const changes: Record<string, { title: string; verb: string; tone?: 'success' | 'warning' }> = {
        approved: { title: 'Richiesta approvata', verb: 'ha approvato', tone: 'success' },
        rejected: { title: 'Richiesta rifiutata', verb: 'ha rifiutato', tone: 'warning' },
        preparing: { title: 'Richiesta in preparazione', verb: 'ha messo in preparazione' },
        delivered: { title: 'Merce consegnata al negozio', verb: 'ha segnato come consegnata', tone: 'success' },
      };
      // La modifica dei pezzi ha una notifica sua, con la motivazione per l'admin del negozio.
      if (data.quantity !== undefined) {
        await notify(strapi, {
          type: 'request.quantity',
          category: 'requests',
          tone: 'warning',
          title: 'Quantità della richiesta modificata',
          message:
            `${operatorName(author)} ha modificato ${subject}: ${data.quantity} pezzi invece di ${previousQuantity}.` +
            (note ? ` Motivazione: ${note}` : ' Nessuna motivazione indicata.'),
          places: [order.place?.documentId],
          metro: true,
          operator: author.documentId,
        });
      }
      const change = changes[status];
      if (change) {
        await notify(strapi, {
          type: `request.${status}`,
          category: 'requests',
          tone: change.tone,
          title: change.title,
          message: `${operatorName(author)} ${change.verb} ${subject} (${order.quantity} pezzi).`,
          places: [order.place?.documentId],
          metro: true,
          operator: author.documentId,
        });
      }

      ctx.body = { request: await loadRequest(documentId) };
    },
  };
});
