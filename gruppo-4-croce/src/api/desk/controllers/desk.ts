/**
 * desk controller: lo sportello del negozio, cioè la pagina iniziale degli operatori.
 * Non ha un content type proprio: legge e scrive beneficiari, distribuzioni, giacenze e ordini.
 */

import type { Core } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { type StockLine, suggestPickup } from '../../../utils/pickup-suggestions';

// Giorni minimi tra due ritiri se il negozio non ha una configurazione.
const DEFAULT_WINDOW_DAYS = 30;
const MAX_MATCHES = 6;
const HISTORY_SIZE = 5;
const RECENT_SIZE = 6;

// Stati degli ordini che il negozio sta ancora aspettando.
const INCOMING = ['approved', 'preparing'];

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

const canonicalStatus = (status: unknown): string => {
  if (typeof status !== 'string' || !status.trim()) return 'pending';
  const normalized = status.trim().toLocaleLowerCase('it');
  return STATUS_ALIASES[normalized] ?? normalized;
};

// I valori dell'enum dei ruoli hanno una virgola finale: la togliamo prima di confrontarli.
const isSuperAdmin = (operator: any): boolean =>
  (operator?.role ?? '').replace(/,+$/, '').trim() === 'super-admin';

const today = (): string => new Date().toISOString().slice(0, 10);
const italianDate = (iso: string): string => iso.split('-').reverse().join('/');
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
// Età compiuta alla data indicata, o null se la data di nascita manca.
const ageOn = (birthDate: unknown, date: string): number | null => {
  if (typeof birthDate !== 'string' || !birthDate) return null;
  const years = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return date.slice(5) >= birthDate.slice(5) ? years : years - 1;
};
const addDays = (date: string, days: number): string =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

const DISTRIBUTION_POPULATE = {
  beneficiary: true,
  place: true,
  alert: true,
  distribution_items: { populate: { product: true } },
} as const;

export default ({ strapi }: { strapi: Core.Strapi }) => {
  const published = (uid: any, params: any = {}): Promise<any[]> =>
    strapi.documents(uid).findMany({ status: 'published', ...params });

  const currentOperator = (ctx: any): Promise<any> =>
    strapi.documents('api::operator.operator').findOne({
      documentId: ctx.state.operatorDocumentId,
      status: 'published',
      populate: { place: { populate: { config: true } } },
    });

  // Il magazzino centrale è la sede degli operatori admin-metro.
  const metroPlace = async (): Promise<any> => {
    const admins = await published('api::operator.operator', {
      filters: { role: { $startsWith: 'admin-metro' } },
      populate: { place: true },
    });
    return admins.find((admin) => admin.place)?.place ?? null;
  };

  // Sede su cui lavora l'operatore: la propria. Solo il super admin può sceglierne un'altra.
  const placeOf = async (ctx: any, operator: any): Promise<any> => {
    const requested = ctx.query.place;
    if (isSuperAdmin(operator) && typeof requested === 'string' && requested) {
      return strapi.documents('api::place.place').findOne({
        documentId: requested,
        populate: { config: true },
      });
    }
    return operator?.place ?? null;
  };

  const windowOf = (place: any): number => place?.config?.window_days ?? DEFAULT_WINDOW_DAYS;

  const storagesOf = (place: any, product?: string): Promise<any[]> =>
    published('api::storage.storage', {
      filters: {
        place: { documentId: place.documentId },
        ...(product ? { product: { documentId: product } } : {}),
      },
      populate: { product: { populate: { category: true } } },
    });

  const toPickup = (distribution: any) => ({
    documentId: distribution.documentId,
    date: distribution.delivery_date,
    shop: distribution.place?.name ?? null,
    beneficiary: distribution.beneficiary?.code ?? null,
    items: (distribution.distribution_items ?? [])
      .filter((item: any) => item.product)
      .map((item: any) => ({ name: item.product.name, quantity: item.quantity })),
    alert: distribution.alert ? (distribution.alert.motivation ?? 'Ritiro segnalato') : null,
  });

  // Scheda del beneficiario come serve allo sportello: chi è, quando ha ritirato e se può ritirare oggi.
  const toProfile = async (beneficiary: any, verified: boolean, windowDays: number) => {
    const pickups = await published('api::distribution.distribution', {
      filters: { beneficiary: { documentId: beneficiary.documentId } },
      sort: ['delivery_date:desc', 'createdAt:desc'],
      populate: DISTRIBUTION_POPULATE,
    });
    const last = pickups[0] ?? null;
    const daysSince = last ? daysBetween(last.delivery_date, today()) : null;
    return {
      documentId: beneficiary.documentId,
      code: beneficiary.code,
      birthDate: beneficiary.birth_date,
      familySize: beneficiary.family_size ?? null,
      childrenCount: beneficiary.children_count ?? null,
      // Un'iscrizione non ancora verificata resta in bozza e non può ritirare.
      verified,
      pickups: pickups.length,
      alerts: pickups.filter((pickup) => pickup.alert).length,
      daysSince,
      windowDays,
      // Ritirare prima che sia passata la finestra del negozio genera una segnalazione.
      early: daysSince !== null && daysSince < windowDays,
      nextDate: last ? addDays(last.delivery_date, windowDays) : null,
      history: pickups.slice(0, HISTORY_SIZE).map(toPickup),
    };
  };

  const findOrCreateStatus = async (name: string): Promise<any> => {
    const statuses = await published('api::status.status');
    return (
      statuses.find((status) => canonicalStatus(status.name) === name) ??
      strapi.documents('api::status.status').create({ data: { name }, status: 'published' })
    );
  };

  // Scala `quantity` pezzi dalle giacenze indicate, partendo dalla prima.
  const takeStock = async (storages: any[], quantity: number) => {
    let left = quantity;
    for (const storage of storages) {
      const taken = Math.min(left, storage.quantity);
      if (taken > 0) {
        await strapi.documents('api::storage.storage').update({
          documentId: storage.documentId,
          data: { quantity: storage.quantity - taken },
          status: 'published',
        });
        left -= taken;
      }
    }
  };

  const addStock = async (place: any, product: string, quantity: number) => {
    const [storage] = await storagesOf(place, product);
    if (storage) {
      await strapi.documents('api::storage.storage').update({
        documentId: storage.documentId,
        data: { quantity: storage.quantity + quantity },
        status: 'published',
      });
    } else {
      await strapi.documents('api::storage.storage').create({
        data: { quantity, product, place: place.documentId },
        status: 'published',
      });
    }
  };

  const available = (storages: any[]): number =>
    storages.reduce((sum, storage) => sum + (storage.quantity ?? 0), 0);

  // Giacenze della sede sommate per prodotto, in ordine alfabetico.
  const stockOf = (storages: any[]): StockLine[] => {
    const stock = new Map<string, StockLine>();
    for (const storage of storages) {
      const product = storage.product;
      if (!product) continue;
      const row = stock.get(product.documentId) ?? {
        documentId: product.documentId,
        name: product.name,
        category: product.category?.name ?? 'Senza categoria',
        quantity: 0,
      };
      row.quantity += storage.quantity ?? 0;
      stock.set(product.documentId, row);
    }
    return [...stock.values()].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  };

  return {
    // Situazione del negozio: attività di oggi, ordini in arrivo, giacenze e ultimi ritiri.
    async overview(ctx: any) {
      const operator = await currentOperator(ctx);
      const shop = await placeOf(ctx, operator);
      // Il super admin riceve l'elenco delle sedi tra cui scegliere.
      const places = isSuperAdmin(operator)
        ? (await strapi.documents('api::place.place').findMany({ sort: 'name' })).map((place) => ({
            documentId: place.documentId,
            name: place.name,
          }))
        : [];
      if (!shop) {
        ctx.body = {
          shop: null,
          places,
          today: { pickups: 0, people: 0 },
          arrivals: [],
          stock: [],
          recent: [],
        };
        return;
      }

      const atShop = { place: { documentId: shop.documentId } };
      const [todays, recent, storages, orders] = await Promise.all([
        published('api::distribution.distribution', {
          filters: { ...atShop, delivery_date: today() },
          populate: { beneficiary: true },
        }),
        published('api::distribution.distribution', {
          filters: atShop,
          sort: ['delivery_date:desc', 'createdAt:desc'],
          limit: RECENT_SIZE,
          populate: DISTRIBUTION_POPULATE,
        }),
        storagesOf(shop),
        published('api::order.order', {
          filters: atShop,
          sort: 'creation_date:desc',
          populate: { products: true, status_id: true },
        }),
      ]);

      // Persone servite oggi: i nuclei dei beneficiari che hanno ritirato, contati una volta.
      const families = new Map<string, number>();
      for (const { beneficiary } of todays) {
        if (beneficiary) families.set(beneficiary.documentId, beneficiary.family_size ?? 1);
      }

      ctx.body = {
        shop: { documentId: shop.documentId, name: shop.name, windowDays: windowOf(shop) },
        places,
        today: {
          pickups: todays.length,
          people: [...families.values()].reduce((sum, size) => sum + size, 0),
        },
        arrivals: orders
          .map((order) => ({
            documentId: order.documentId,
            status: canonicalStatus(order.status_id?.name),
            createdDate: order.creation_date,
            quantity: order.quantity,
            mode: order.mode,
            products: (order.products ?? []).map((product: any) => product.name),
          }))
          .filter((order) => INCOMING.includes(order.status)),
        stock: stockOf(storages),
        recent: recent.map(toPickup),
      };
    },

    // Prodotti consigliati per un beneficiario, tra quelli in giacenza nella sede.
    async suggestions(ctx: any) {
      const operator = await currentOperator(ctx);
      const [shop, beneficiary] = await Promise.all([
        placeOf(ctx, operator),
        strapi.documents('api::beneficiary.beneficiary').findOne({
          documentId: ctx.params.documentId,
          status: 'published',
        }),
      ]);
      if (!shop || !beneficiary) {
        ctx.body = { suggestions: [] };
        return;
      }

      const [storages, pickups] = await Promise.all([
        storagesOf(shop),
        published('api::distribution.distribution', {
          filters: { beneficiary: { documentId: beneficiary.documentId } },
          sort: ['delivery_date:desc', 'createdAt:desc'],
          populate: { distribution_items: { populate: { product: true } } },
        }),
      ]);

      ctx.body = {
        suggestions: suggestPickup(
          {
            age: ageOn(beneficiary.birth_date, today()),
            familySize: beneficiary.family_size ?? 1,
            childrenCount: beneficiary.children_count ?? 0,
          },
          stockOf(storages),
          pickups.map((pickup) => ({
            date: pickup.delivery_date,
            items: (pickup.distribution_items ?? [])
              .filter((item: any) => item.product)
              .map((item: any) => ({ product: item.product.documentId, quantity: item.quantity })),
          })),
          today(),
        ),
      };
    },

    // Cerca i beneficiari per codice, come farebbe l'operatore quando la persona si presenta.
    async beneficiaries(ctx: any) {
      const query = String(ctx.query.query ?? '').trim();
      if (!query) {
        ctx.body = { beneficiaries: [] };
        return;
      }

      const operator = await currentOperator(ctx);
      const [matches, verified] = await Promise.all([
        strapi.documents('api::beneficiary.beneficiary').findMany({
          status: 'draft',
          filters: { code: { $containsi: query } },
          sort: 'code',
          limit: MAX_MATCHES,
        }),
        published('api::beneficiary.beneficiary', { fields: ['code'] }),
      ]);
      const verifiedIds = new Set(verified.map((row) => row.documentId));
      const windowDays = windowOf(await placeOf(ctx, operator));

      ctx.body = {
        beneficiaries: await Promise.all(
          matches.map((match) => toProfile(match, verifiedIds.has(match.documentId), windowDays)),
        ),
      };
    },

    // Registra ciò che il beneficiario ha appena ritirato e scala le giacenze del negozio.
    async pickup(ctx: any) {
      const { beneficiary: beneficiaryId, items, report, motivation } = ctx.request.body ?? {};

      const operator = await currentOperator(ctx);
      const shop = await placeOf(ctx, operator);
      if (!shop) return ctx.forbidden('Non sei assegnato a nessun negozio');

      const beneficiary =
        typeof beneficiaryId === 'string' && beneficiaryId
          ? await strapi.documents('api::beneficiary.beneficiary').findOne({
              documentId: beneficiaryId,
              status: 'published',
            })
          : null;
      if (!beneficiary) {
        return ctx.badRequest('Il beneficiario non esiste o la sua iscrizione non è ancora verificata');
      }

      const valid =
        Array.isArray(items) &&
        items.length > 0 &&
        items.every(
          (item) =>
            typeof item?.product === 'string' && Number.isInteger(item.quantity) && item.quantity >= 1,
        ) &&
        new Set(items.map((item) => item.product)).size === items.length;
      if (!valid) return ctx.badRequest('Indica almeno un prodotto con una quantità intera maggiore di zero');

      const note = typeof motivation === 'string' ? motivation.trim() : '';
      if (report && !note) return ctx.badRequest('Scrivi il motivo della segnalazione');

      // Prima si controlla tutto, poi si scrive: un ritiro non deve restare registrato a metà.
      const lines: { product: string; quantity: number; storages: any[] }[] = [];
      for (const { product, quantity } of items) {
        const storages = await storagesOf(shop, product);
        if (available(storages) < quantity) {
          const name = storages[0]?.product?.name ?? 'un prodotto';
          return ctx.badRequest(`In negozio non ci sono abbastanza pezzi di ${name}`);
        }
        lines.push({ product, quantity, storages });
      }

      const windowDays = windowOf(shop);
      const before = await toProfile(beneficiary, true, windowDays);

      const distribution = await strapi.documents('api::distribution.distribution').create({
        data: {
          delivery_date: today(),
          created_date: today(),
          beneficiary: beneficiary.documentId,
          place: shop.documentId,
          operator: operator.documentId,
        },
        status: 'published',
      });

      for (const line of lines) {
        await strapi.documents('api::distribution-item.distribution-item').create({
          data: {
            quantity: line.quantity,
            product: line.product,
            distributions: [distribution.documentId],
          },
          status: 'published',
        });
        await takeStock(line.storages, line.quantity);
      }

      const last = before.history[0];
      const reasons = [
        before.early && last
          ? `Il beneficiario ${beneficiary.code} ha già ritirato un pacco il ${italianDate(last.date)}` +
            `${last.shop ? ` presso ${last.shop}` : ''}: sono passati ${before.daysSince} giorni, ` +
            `meno dei ${windowDays} previsti.`
          : '',
        report ? note : '',
      ].filter(Boolean);

      if (reasons.length) {
        await strapi.documents('api::alert.alert').create({
          data: {
            created_date: today(),
            motivation: reasons.join(' '),
            distribution: distribution.documentId,
            operator: operator.documentId,
          },
          status: 'published',
        });
      }

      const pieces = lines.reduce((sum, line) => sum + line.quantity, 0);
      await notify(strapi, {
        type: 'pickup.registered',
        category: 'pickups',
        tone: 'success',
        title: 'Ritiro registrato',
        message: `${operatorName(operator)} ha consegnato ${pieces} pezzi a ${beneficiary.code} presso ${shop.name}.`,
        places: [shop.documentId],
        operator: operator.documentId,
      });
      if (reasons.length) {
        await notify(strapi, {
          type: 'pickup.alerted',
          category: 'pickups',
          tone: 'warning',
          title: `Ritiro segnalato: ${beneficiary.code}`,
          message: reasons.join(' '),
          places: [shop.documentId],
          operator: operator.documentId,
        });
      }

      ctx.status = 201;
      ctx.body = {
        alerted: reasons.length > 0,
        beneficiary: await toProfile(beneficiary, true, windowDays),
      };
    },

    // Il negozio conferma che la merce spedita da Metro è arrivata: la giacenza passa al negozio.
    async receive(ctx: any) {
      const operator = await currentOperator(ctx);
      const shop = await placeOf(ctx, operator);
      if (!shop) return ctx.forbidden('Non sei assegnato a nessun negozio');

      const order: any = await strapi.documents('api::order.order').findOne({
        documentId: ctx.params.documentId,
        status: 'published',
        populate: { products: true, place: true, status_id: true },
      });
      if (!order || order.place?.documentId !== shop.documentId) {
        return ctx.notFound('Ordine non trovato');
      }
      if (canonicalStatus(order.status_id?.name) !== 'preparing') {
        return ctx.badRequest('Si può segnare come arrivato solo un ordine in preparazione');
      }

      const metro = await metroPlace();
      const sources: { product: any; storages: any[] }[] = [];
      for (const product of order.products ?? []) {
        const storages = metro ? await storagesOf(metro, product.documentId) : [];
        if (metro && available(storages) < order.quantity) {
          return ctx.badRequest(`Giacenza insufficiente in Metro per ${product.name}`);
        }
        sources.push({ product, storages });
      }

      for (const { product, storages } of sources) {
        await takeStock(storages, order.quantity);
        await addStock(shop, product.documentId, order.quantity);
      }

      const delivered = await findOrCreateStatus('delivered');
      await strapi.documents('api::order.order').update({
        documentId: order.documentId,
        data: { status_id: delivered.documentId },
        status: 'published',
      });

      await notify(strapi, {
        type: 'request.received',
        category: 'requests',
        tone: 'success',
        title: 'Merce arrivata in negozio',
        message:
          `${operatorName(operator)} ha segnato l'arrivo di ${order.quantity} pezzi di ` +
          `${(order.products ?? []).map((product: any) => product.name).join(', ') || 'merce'} presso ${shop.name}.`,
        places: [shop.documentId],
        metro: true,
        operator: operator.documentId,
      });

      ctx.body = { documentId: order.documentId };
    },
  };
};
