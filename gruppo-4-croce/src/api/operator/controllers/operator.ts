/**
 * operator controller
 */

import { factories } from '@strapi/strapi';
import { createOperatorToken } from '../../../utils/operator-token';

const UID = 'api::operator.operator';
const SHOP_ADMIN_ROLE = 'admin-negozio';
type OperatorWithPlace = { place?: { documentId: string; name: string } | null };

const relation = (value: any): any => value?.data ?? value ?? null;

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
      token: createOperatorToken(operator.documentId, process.env.JWT_SECRET ?? ''),
    };
  },

  async dashboard(ctx) {
    const [products, beneficiaries, distributions, inbounds] = await Promise.all([
      strapi.documents('api::product.product').findMany({
        status: 'published',
        populate: { storages: true },
      }),
      strapi.documents('api::beneficiary.beneficiary').findMany({ status: 'published' }),
      strapi.documents('api::distribution.distribution').findMany({
        status: 'published',
        populate: {
          beneficiary: true,
          operator: true,
          distribution_items: { populate: { product: true } },
        },
      }),
      strapi.documents('api::inbound.inbound').findMany({
        status: 'published',
        populate: { product: true, operator: true },
      }),
    ]);

    ctx.body = { data: { products, beneficiaries, distributions, inbounds } };
  },

  async warehouse(ctx) {
    const [products, categories, metroOperators] = await Promise.all([
      strapi.documents('api::product.product').findMany({
        status: 'published',
        sort: 'name',
        populate: { category: true, storages: { populate: { place: true } } },
      }),
      strapi.documents('api::category.category').findMany({ status: 'published', sort: 'name' }),
      strapi.documents(UID).findMany({
        status: 'published',
        filters: { role: { $eq: 'admin-metro,' } },
        populate: { place: true },
      }) as unknown as Promise<OperatorWithPlace[]>,
    ]);
    const metro = metroOperators.find((operator) => operator.place)?.place;
    const metroStorages = metro
      ? await strapi.documents('api::storage.storage').findMany({
          status: 'published',
          filters: { place: { documentId: metro.documentId } },
          populate: { product: true },
        })
      : [];
    const metroStock = new Map<string, number>();
    for (const storage of metroStorages) {
      const product = relation(storage.product);
      if (product) metroStock.set(product.documentId, (metroStock.get(product.documentId) ?? 0) + (storage.quantity ?? 0));
    }

    ctx.body = {
      data: {
        products: products.map((product) => ({
          ...product,
          reservationStock: metroStock.get(product.documentId) ?? 0,
        })),
        categories,
      },
    };
  },

  async createWarehouseProduct(ctx) {
    const { name, unit, category } = ctx.request.body ?? {};

    if (typeof name !== 'string' || !name.trim()) {
      return ctx.badRequest('Il nome del prodotto è obbligatorio');
    }
    if (!Number.isInteger(unit) || unit < 1) {
      return ctx.badRequest('L’unità deve essere un numero intero maggiore di zero');
    }
    if (typeof category !== 'string' || !category) {
      return ctx.badRequest('Seleziona una categoria');
    }

    const categoryRecord = await strapi.documents('api::category.category').findOne({
      documentId: category,
      status: 'published',
    });
    if (!categoryRecord) return ctx.badRequest('Categoria non trovata');

    const product = await strapi.documents('api::product.product').create({
      data: {
        name: name.trim(),
        unit,
        category: categoryRecord.documentId,
      },
      status: 'published',
    });

    ctx.status = 201;
    ctx.body = { data: product };
  },

  async shopOrders(ctx) {
    const operatorId = ctx.state.operatorDocumentId;
    const operator = await strapi.documents(UID).findOne({
      documentId: operatorId,
      status: 'published',
      populate: { place: true },
    });
    if (!operator || operator.role?.replace(/,$/, '') !== SHOP_ADMIN_ROLE) {
      return ctx.forbidden('La pagina delle ordinazioni è riservata agli amministratori dei negozi');
    }
    if (!operator.place) return ctx.badRequest('Il profilo non è associato a un negozio');

    const [orders, products, metroOperators] = await Promise.all([
      strapi.documents('api::order.order').findMany({
        status: 'published',
        filters: { place: { documentId: operator.place.documentId } },
        sort: 'createdAt:desc',
        populate: { products: true, status_id: true },
      }),
      strapi.documents('api::product.product').findMany({
        status: 'published',
        sort: 'name',
        populate: { category: true, order: true },
      }),
      strapi.documents(UID).findMany({
        status: 'published',
        filters: { role: { $eq: 'admin-metro,' } },
        populate: { place: true },
      }) as unknown as Promise<OperatorWithPlace[]>,
    ]);
    const metro = metroOperators.find((item) => item.place)?.place;
    const stocks = metro
      ? await strapi.documents('api::storage.storage').findMany({
          status: 'published',
          filters: { place: { documentId: metro.documentId } },
          populate: { product: true },
        })
      : [];
    const stockByProduct = new Map<string, number>();
    for (const storage of stocks) {
      const product = relation(storage.product);
      if (product) stockByProduct.set(product.documentId, (stockByProduct.get(product.documentId) ?? 0) + (storage.quantity ?? 0));
    }

    ctx.body = {
      data: {
        shop: { documentId: operator.place.documentId, name: operator.place.name },
        orders: orders.map((order) => ({
          documentId: order.documentId,
          createdAt: order.creation_date ?? order.createdAt,
          quantity: order.quantity,
          mode: order.mode,
          status: relation(order.status_id)?.name ?? 'In attesa',
          products: (order.products ?? []).map((product: any) => ({ documentId: product.documentId, name: product.name })),
        })),
        products: products
          .filter((product) => !relation(product.order) && (stockByProduct.get(product.documentId) ?? 0) > 0)
          .map((product) => ({
            documentId: product.documentId,
            name: product.name,
            category: relation(product.category)?.name ?? 'Senza categoria',
            stock: stockByProduct.get(product.documentId) ?? 0,
          })),
      },
    };
  },

  async createShopOrder(ctx) {
    const operatorId = ctx.state.operatorDocumentId;
    const operator = await strapi.documents(UID).findOne({
      documentId: operatorId,
      status: 'published',
      populate: { place: true },
    });
    if (!operator || operator.role?.replace(/,$/, '') !== SHOP_ADMIN_ROLE) {
      return ctx.forbidden('Solo gli amministratori dei negozi possono prenotare prodotti');
    }
    if (!operator.place) return ctx.badRequest('Il profilo non è associato a un negozio');

    const { product: productId, quantity, mode = 'delivered' } = ctx.request.body ?? {};
    if (typeof productId !== 'string' || !productId) return ctx.badRequest('Seleziona un prodotto');
    if (!Number.isInteger(quantity) || quantity < 1) return ctx.badRequest('La quantità deve essere almeno 1');
    if (!['delivered', 'withdrawn'].includes(mode)) return ctx.badRequest('Modalità di ordinazione non valida');

    const product = await strapi.documents('api::product.product').findOne({
      documentId: productId,
      status: 'published',
      populate: { order: true },
    });
    if (!product) return ctx.badRequest('Prodotto non trovato');
    if (relation(product.order)) return ctx.badRequest('Il prodotto è già presente in un’altra ordinazione');

    const [statuses, metroOperators] = await Promise.all([
      strapi.documents('api::status.status').findMany({ status: 'published' }),
      strapi.documents(UID).findMany({
        status: 'published',
        filters: { role: { $eq: 'admin-metro,' } },
        populate: { place: true },
      }) as unknown as Promise<OperatorWithPlace[]>,
    ]);
    const pendingStatus = statuses.find((status) =>
      ['pending', 'in attesa'].includes(String(status.name ?? '').trim().toLocaleLowerCase('it')),
    ) ?? await strapi.documents('api::status.status').create({
      data: { name: 'pending' },
      status: 'published',
    });

    const metro = metroOperators.find((item) => item.place)?.place;
    const metroStock = metro
      ? await strapi.documents('api::storage.storage').findMany({
          status: 'published',
          filters: { place: { documentId: metro.documentId }, product: { documentId: productId } },
        })
      : [];
    const available = metroStock.reduce((sum, storage) => sum + (storage.quantity ?? 0), 0);
    if (quantity > available) return ctx.badRequest(`Disponibilità insufficiente: sono presenti ${available} unità`);

    const today = new Date().toISOString().slice(0, 10);
    const order = await strapi.documents('api::order.order').create({
      data: {
        quantity,
        mode,
        creation_date: today,
        decidet_at: today,
        place: operator.place.documentId,
        operator: operator.documentId,
        status_id: pendingStatus.documentId,
        products: [product.documentId],
      },
      status: 'published',
    });

    ctx.status = 201;
    ctx.body = { data: { documentId: order.documentId } };
  },
}));
