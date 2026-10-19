/**
 * operator controller
 */

import { factories } from '@strapi/strapi';
import { createOperatorToken } from '../../../utils/operator-token';
import { notify, operatorName } from '../../../utils/notify';
import { can, metroPlace, roleOf } from '../../../utils/permissions';

const UID = 'api::operator.operator';
const SHOP_ADMIN_ROLE = 'admin-sede';
type OperatorWithPlace = { place?: { documentId: string; name: string } | null };

const relation = (value: any): any => value?.data ?? value ?? null;

export default factories.createCoreController(UID, ({ strapi }) => {
  const requireMetroAdmin = async (ctx: any) => {
    const operatorId = ctx.state.operatorDocumentId;
    const operator = typeof operatorId === 'string'
      ? await strapi.documents(UID).findOne({ documentId: operatorId, status: 'published' })
      : null;
    if (!operator) {
      ctx.unauthorized('Sessione operatore non valida');
      return null;
    }
    if (!can(operator, 'manageWarehouse')) {
      ctx.forbidden('Operazione riservata agli amministratori Metro');
      return null;
    }
    return operator;
  };

  const requireOperator = async (ctx: any) => {
    const operatorId = ctx.state.operatorDocumentId;
    const operator = typeof operatorId === 'string'
      ? await strapi.documents(UID).findOne({
          documentId: operatorId,
          status: 'published',
          populate: { place: true },
        })
      : null;
    if (!operator) {
      ctx.unauthorized('Sessione operatore non valida');
      return null;
    }
    return operator;
  };

  const requireSettingsAdmin = async (ctx: any) => {
    const operator = await requireOperator(ctx);
    if (!operator) return null;
    if (!can(operator, 'manageStaff')) {
      ctx.forbidden('Operazione riservata agli amministratori');
      return null;
    }
    return operator;
  };

  const requireSuperAdmin = async (ctx: any) => {
    const operator = await requireSettingsAdmin(ctx);
    if (!operator) return null;
    if (roleOf(operator) !== 'super-admin') {
      ctx.forbidden('Solo il super-admin può modificare le impostazioni');
      return null;
    }
    return operator;
  };

  // La merce si carica solo nel magazzino di Metro: ai negozi arriva con le richieste.
  const outsideMetro = async (placeId: unknown): Promise<boolean> =>
    !!placeId && placeId !== (await metroPlace(strapi))?.documentId;
  const METRO_ONLY = 'Puoi gestire solo il magazzino di Metro';

  return {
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
    const viewer: any = await strapi.documents(UID).findOne({
      documentId: ctx.state.operatorDocumentId,
      status: 'published',
      populate: { place: true },
    });
    if (!can(viewer, 'viewWarehouse')) return ctx.forbidden('Non puoi accedere al magazzino');

    const [productRecords, allStorages, categories, places, metroOperators] = await Promise.all([
      strapi.documents('api::product.product').findMany({
        status: 'published',
        sort: 'name',
        populate: { category: true },
      }),
      // Le giacenze si leggono dal lato storage: la relazione inversa sul prodotto può perdersi alla ripubblicazione.
      strapi.documents('api::storage.storage').findMany({
        status: 'published',
        populate: { product: true, place: true },
      }),
      strapi.documents('api::category.category').findMany({ status: 'published', sort: 'name' }),
      strapi.documents('api::place.place').findMany({ sort: 'name' }),
      strapi.documents(UID).findMany({
        status: 'published',
        filters: { role: { $eq: 'admin-croce rossa' } },
        populate: { place: true },
      }) as unknown as Promise<OperatorWithPlace[]>,
    ]);
    // Ognuno vede le giacenze della propria sede; chi gestisce Metro vede quelle di Metro.
    // Nessuno, nemmeno il super admin, vede il magazzino di un negozio che non è il suo.
    const metroOfViewer = metroOperators.find((operator) => operator.place)?.place;
    const visiblePlace = can(viewer, 'manageWarehouse') ? metroOfViewer : viewer?.place;
    const visibleStorages = allStorages.filter(
      (storage) => !!visiblePlace && relation(storage.place)?.documentId === visiblePlace.documentId,
    );

    const storagesByProduct = new Map<string, any[]>();
    for (const storage of visibleStorages) {
      const productId = relation(storage.product)?.documentId;
      if (productId) storagesByProduct.set(productId, [...(storagesByProduct.get(productId) ?? []), storage]);
    }
    const withStorages = productRecords.map((product) => ({ ...product, storages: storagesByProduct.get(product.documentId) ?? [] }));
    // Gli operatori vedono solo ciò che il loro negozio ha; gli admin anche il resto
    // del catalogo, che serve per ordinare o caricare la merce.
    const products = roleOf(viewer) === 'operatore'
      ? withStorages.filter((product) => product.storages.length)
      : withStorages;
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
        // Le sedi in cui si può caricare merce: solo Metro.
        places: can(viewer, 'manageWarehouse')
          ? places.filter((place) => place.documentId === metroOfViewer?.documentId)
          : [],
      },
    };
  },

  async settings(ctx) {
    const operator = await requireOperator(ctx);
    if (!operator) return;

    const profile = await strapi.documents(UID).findOne({
      documentId: operator.documentId,
      status: 'published',
      populate: { place: true },
    });
    if (!profile) return ctx.unauthorized('Sessione operatore non valida');

    const role = profile.role?.trim().replace(/,+$/, '').trim();
    const profilePlace = relation(profile.place);
    const placeId = profilePlace?.documentId;
    const toSettingsOperator = (item: any) => {
      const place = relation(item.place);
      return {
        documentId: item.documentId,
        username: item.username,
        email: item.email,
        name: item.name ?? '',
        surname: item.surname ?? '',
        role: item.role,
        place: place ? { documentId: place.documentId, name: place.name } : null,
      };
    };
    const profileData = toSettingsOperator(profile);

    if (!can(profile, 'manageStaff')) {
      ctx.body = {
        data: {
          profile: profileData,
          places: [],
          operators: [],
          products: [],
          categories: [],
          summary: { products: 0, categories: 0, transferLimits: 0, operators: 0 },
        },
      };
      return;
    }

    if (role === SHOP_ADMIN_ROLE) {
      const operators = placeId
        ? await strapi.documents(UID).findMany({
            status: 'published',
            sort: 'name',
            filters: { place: { documentId: placeId } },
            populate: { place: true },
          })
        : [];
      ctx.body = {
        data: {
          profile: profileData,
          places: [],
          operators: operators.map(toSettingsOperator),
          products: [],
          categories: [],
          summary: { products: 0, categories: 0, transferLimits: 0, operators: operators.length },
        },
      };
      return;
    }

    const scopedPlaceId = role === 'admin-croce rossa' ? (await metroPlace(strapi))?.documentId : placeId;
    const scopedOperators = role === 'super-admin'
      ? strapi.documents(UID).findMany({ status: 'published', sort: 'name', populate: { place: true } })
      : scopedPlaceId
        ? strapi.documents(UID).findMany({
            status: 'published',
            sort: 'name',
            filters: { place: { documentId: scopedPlaceId } },
            populate: { place: true },
          })
        : Promise.resolve([]);
    const [places, products, categories, transferLimits, operators] = await Promise.all([
      strapi.documents('api::place.place').findMany({ sort: 'name', populate: { config: true } }),
      strapi.documents('api::product.product').findMany({
        status: 'published',
        sort: 'name',
        populate: { category: true, transfer_limit: true },
      }),
      strapi.documents('api::category.category').findMany({ status: 'published', sort: 'name' }),
      strapi.documents('api::transfer-limit.transfer-limit').findMany({ status: 'published' }),
      scopedOperators,
    ]);

    ctx.body = {
      data: {
        profile: profileData,
        places: places.map((place) => ({
          documentId: place.documentId,
          name: place.name,
          address: place.addres ?? '',
          windowDays: relation(place.config)?.window_days ?? 30,
        })),
        operators: operators.map(toSettingsOperator),
        products: products.map((product) => ({
          documentId: product.documentId,
          name: product.name,
          category: relation(product.category)?.name ?? 'Senza categoria',
          unit: product.unit,
          maxQuantity: relation(product.transfer_limit)?.max_quantity ?? null,
        })),
        categories: categories.map((category) => ({
          documentId: category.documentId,
          name: category.name,
        })),
        summary: {
          products: products.length,
          categories: categories.length,
          transferLimits: transferLimits.length,
          operators: operators.length,
        },
      },
    };
  },

  async updateSettingsProfile(ctx) {
    const operator = await requireSuperAdmin(ctx);
    if (!operator) return;

    const { name, surname, email } = ctx.request.body ?? {};
    if ([name, surname, email].some((value) => typeof value !== 'string')) {
      return ctx.badRequest('Nome, cognome ed email sono obbligatori');
    }
    const normalizedEmail = email.trim().toLocaleLowerCase('it');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return ctx.badRequest('Inserisci un indirizzo email valido');
    }

    const duplicate = await strapi.documents(UID).findMany({
      filters: { email: { $eqi: normalizedEmail } },
      status: 'published',
    });
    if (duplicate.some((item) => item.documentId !== operator.documentId)) {
      return ctx.badRequest('Questa email è già associata a un altro operatore');
    }

    const updated = await strapi.documents(UID).update({
      documentId: operator.documentId,
      data: { name: name.trim(), surname: surname.trim(), email: normalizedEmail },
      status: 'published',
      populate: { place: true },
    });
    if (!updated) return ctx.notFound('Operatore non trovato');

    ctx.body = {
      data: {
        documentId: updated.documentId,
        username: updated.username,
        email: updated.email,
        name: updated.name ?? '',
        surname: updated.surname ?? '',
        role: updated.role,
        place: relation(updated.place)
          ? { documentId: relation(updated.place).documentId, name: relation(updated.place).name }
          : null,
      },
    };
  },

  async updateSettingsPassword(ctx) {
    const operator = await requireOperator(ctx);
    if (!operator) return;

    const { currentPassword, newPassword } = ctx.request.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return ctx.badRequest('Inserisci la password attuale e quella nuova');
    }
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) {
      return ctx.badRequest('La nuova password deve contenere almeno 8 caratteri e non superare 72 byte');
    }
    if (currentPassword === newPassword) return ctx.badRequest('La nuova password deve essere diversa da quella attuale');

    const versions = await strapi.db.query(UID).findMany({
      where: { documentId: operator.documentId },
    });
    const published = versions.find((version) => version.publishedAt);
    const draft = versions.find((version) => !version.publishedAt && version.documentId === published?.documentId);
    const hash = draft?.password ?? published?.password;
    const userService = strapi.plugin('users-permissions').service('user');
    if (!hash || !(await userService.validatePassword(currentPassword, hash))) {
      return ctx.badRequest('La password attuale non è corretta');
    }

    await strapi.documents(UID).update({
      documentId: operator.documentId,
      data: { password: newPassword },
      status: 'published',
    });
    ctx.body = { data: { updated: true } };
  },

  async resetOperatorPassword(ctx) {
    const actor = await requireSettingsAdmin(ctx);
    if (!actor) return;

    const { documentId } = ctx.params;
    const { newPassword } = ctx.request.body ?? {};
    if (typeof newPassword !== 'string') return ctx.badRequest('Inserisci la nuova password');
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) {
      return ctx.badRequest('La nuova password deve contenere almeno 8 caratteri e non superare 72 byte');
    }

    const target = await strapi.documents(UID).findOne({
      documentId,
      status: 'published',
      populate: { place: true },
    });
    if (!target) return ctx.notFound('Operatore non trovato');

    const actorRole = roleOf(actor);
    const targetRole = roleOf(target);
    if (actorRole !== 'super-admin') {
      if (!['intervistatore', 'operatore'].includes(targetRole)) {
        return ctx.forbidden('Puoi reimpostare solo le password degli operatori della tua sede');
      }

      const targetPlaceId = relation(target.place)?.documentId;
      const allowedPlaceId = actorRole === 'admin-croce rossa'
        ? (await metroPlace(strapi))?.documentId
        : relation(actor.place)?.documentId;
      if (!allowedPlaceId || targetPlaceId !== allowedPlaceId) {
        return ctx.forbidden('Puoi reimpostare solo le password degli operatori della tua sede');
      }
    }

    const updated = await strapi.documents(UID).update({
      documentId: target.documentId,
      data: { password: newPassword },
      status: 'published',
    });
    if (!updated) return ctx.notFound('Operatore non trovato');
    ctx.body = { data: { documentId: target.documentId, updated: true } };
  },

  async updatePickupWindow(ctx) {
    const operator = await requireSuperAdmin(ctx);
    if (!operator) return;

    const { placeId, windowDays } = ctx.request.body ?? {};
    if (typeof placeId !== 'string' || !placeId) return ctx.badRequest('Seleziona una sede');
    if (!Number.isInteger(windowDays) || windowDays < 1) {
      return ctx.badRequest('I giorni tra i ritiri devono essere un numero intero maggiore di zero');
    }

    const place = await strapi.documents('api::place.place').findOne({
      documentId: placeId,
      populate: { config: true },
    });
    if (!place) return ctx.badRequest('Sede non trovata');

    const config = relation(place.config);
    if (config?.documentId) {
      await strapi.documents('api::config.config').update({
        documentId: config.documentId,
        data: { window_days: windowDays },
        status: 'published',
      });
    } else {
      await strapi.documents('api::config.config').create({
        data: { window_days: windowDays, places: [place.documentId] },
        status: 'published',
      });
    }

    ctx.body = { data: { placeId, windowDays } };
  },

  async createWarehouseProduct(ctx) {
    const operator = await requireMetroAdmin(ctx);
    if (!operator) return;

    const { name, unit, unit_value: unitValue, category, quantity = 0, place } = ctx.request.body ?? {};

    if (typeof name !== 'string' || !name.trim()) {
      return ctx.badRequest('Il nome del prodotto è obbligatorio');
    }
    if (!Number.isInteger(unit) || unit < 1) {
      return ctx.badRequest('L’unità deve essere un numero intero maggiore di zero');
    }
    if (typeof unitValue !== 'number' || !Number.isFinite(unitValue) || unitValue < 0) {
      return ctx.badRequest('Il prezzo originale deve essere un numero uguale o maggiore di zero');
    }
    if (typeof category !== 'string' || !category) {
      return ctx.badRequest('Seleziona una categoria');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return ctx.badRequest('La quantità iniziale deve essere un numero intero uguale o maggiore di zero');
    }
    if (quantity > 0 && (typeof place !== 'string' || !place)) {
      return ctx.badRequest('Seleziona il magazzino della giacenza iniziale');
    }
    if (await outsideMetro(place)) return ctx.forbidden(METRO_ONLY);

    const [categoryRecord, placeRecord] = await Promise.all([
      strapi.documents('api::category.category').findOne({ documentId: category, status: 'published' }),
      place ? strapi.documents('api::place.place').findOne({ documentId: place }) : Promise.resolve(null),
    ]);
    if (!categoryRecord) return ctx.badRequest('Categoria non trovata');
    if (quantity > 0 && !placeRecord) return ctx.badRequest('Magazzino non trovato');

    const product = await strapi.documents('api::product.product').create({
      data: {
        name: name.trim(),
        unit,
        unit_value: unitValue,
        category: categoryRecord.documentId,
      },
      status: 'published',
    });
    if (quantity > 0 && placeRecord) {
      await strapi.documents('api::storage.storage').create({
        data: { quantity, product: product.documentId, place: placeRecord.documentId },
        status: 'published',
      });
    }

    await notify(strapi, {
      type: 'warehouse.product-created',
      category: 'warehouse',
      title: 'Nuovo prodotto in catalogo',
      message:
        `${operatorName(operator)} ha aggiunto ${product.name}` +
        (quantity > 0 && placeRecord ? ` con ${quantity} pezzi presso ${placeRecord.name}.` : '.'),
      places: [placeRecord?.documentId],
      metro: true,
      operator: operator.documentId,
    });

    ctx.status = 201;
    ctx.body = { data: product };
  },

  async updateWarehouseProduct(ctx) {
    const operator = await requireMetroAdmin(ctx);
    if (!operator) return;

    const { documentId } = ctx.params;
    const { name, unit, unit_value: unitValue, category, quantity, place, storage: storageId } = ctx.request.body ?? {};
    const product = await strapi.documents('api::product.product').findOne({
      documentId,
      status: 'published',
      populate: { storages: true },
    });
    if (!product) return ctx.notFound('Prodotto non trovato');
    if (typeof name !== 'string' || !name.trim()) return ctx.badRequest('Il nome del prodotto è obbligatorio');
    if (!Number.isInteger(unit) || unit < 1) return ctx.badRequest('L’unità deve essere un intero maggiore di zero');
    if (typeof unitValue !== 'number' || !Number.isFinite(unitValue) || unitValue < 0) return ctx.badRequest('Il prezzo originale deve essere un numero uguale o maggiore di zero');
    if (typeof category !== 'string' || !category) return ctx.badRequest('Seleziona una categoria');
    if (!Number.isInteger(quantity) || quantity < 0) return ctx.badRequest('La quantità deve essere un intero uguale o maggiore di zero');
    if (typeof place !== 'string' || !place) return ctx.badRequest('Seleziona il magazzino');
    if (await outsideMetro(place)) return ctx.forbidden(METRO_ONLY);

    const [categoryRecord, placeRecord] = await Promise.all([
      strapi.documents('api::category.category').findOne({ documentId: category, status: 'published' }),
      strapi.documents('api::place.place').findOne({ documentId: place }),
    ]);
    if (!categoryRecord) return ctx.badRequest('Categoria non trovata');
    if (!placeRecord) return ctx.badRequest('Magazzino non trovato');

    let existingStorage: any = null;
    if (storageId) {
      existingStorage = await strapi.documents('api::storage.storage').findOne({
        documentId: storageId,
        status: 'published',
        populate: { product: true },
      });
      if (!existingStorage || relation(existingStorage.product)?.documentId !== documentId) {
        return ctx.badRequest('Giacenza non associata al prodotto');
      }
    }

    const updatedProduct = await strapi.documents('api::product.product').update({
      documentId,
      data: { name: name.trim(), unit, unit_value: unitValue, category: categoryRecord.documentId },
      status: 'published',
    });

    if (storageId) {
      await strapi.documents('api::storage.storage').update({
        documentId: storageId,
        data: { quantity, place: placeRecord.documentId },
        status: 'published',
      });
    } else if (quantity > 0) {
      await strapi.documents('api::storage.storage').create({
        data: { quantity, product: documentId, place: placeRecord.documentId },
        status: 'published',
      });
    }

    const persistedProduct = (await strapi.documents('api::product.product').findOne({
      documentId,
      status: 'published',
    })) ?? updatedProduct;
    await notify(strapi, {
      type: 'warehouse.product-updated',
      category: 'warehouse',
      title: 'Prodotto modificato',
      message: `${operatorName(operator)} ha modificato ${name.trim()}: ${quantity} pezzi presso ${placeRecord.name}.`,
      places: [placeRecord.documentId],
      metro: true,
      operator: operator.documentId,
    });

    ctx.body = { data: { documentId, unit: persistedProduct?.unit, unit_value: persistedProduct?.unit_value } };
  },

  async deleteWarehouseProduct(ctx) {
    const operator = await requireMetroAdmin(ctx);
    if (!operator) return;

    const { documentId } = ctx.params;
    const product = await strapi.documents('api::product.product').findOne({
      documentId,
      status: 'published',
    });
    if (!product) return ctx.notFound('Prodotto non trovato');

    const [orders, inbounds, distributionItems] = await Promise.all([
      strapi.documents('api::order.order').findMany({ status: 'published', filters: { products: { documentId } } }),
      strapi.documents('api::inbound.inbound').findMany({ status: 'published', filters: { product: { documentId } } }),
      strapi.documents('api::distribution-item.distribution-item').findMany({ status: 'published', filters: { product: { documentId } } }),
    ]);
    if (orders.length || inbounds.length || distributionItems.length) {
      return ctx.badRequest('Non puoi eliminare un prodotto già usato in ordini, carichi o distribuzioni');
    }

    const storages = await strapi.documents('api::storage.storage').findMany({
      status: 'published',
      filters: { product: { documentId } },
    });
    for (const storage of storages) {
      await strapi.documents('api::storage.storage').delete({ documentId: storage.documentId });
    }
    await strapi.documents('api::product.product').delete({ documentId });
    await notify(strapi, {
      type: 'warehouse.product-deleted',
      category: 'warehouse',
      tone: 'warning',
      title: 'Prodotto eliminato',
      message: `${operatorName(operator)} ha eliminato ${product.name} dal catalogo.`,
      metro: true,
      operator: operator.documentId,
    });

    ctx.body = { data: { documentId } };
  },

  async addWarehouseStock(ctx) {
    const operator = await requireMetroAdmin(ctx);
    if (!operator) return;

    const { documentId } = ctx.params;
    const { quantity, place: placeId } = ctx.request.body ?? {};
    if (!Number.isInteger(quantity) || quantity < 1) return ctx.badRequest('Inserisci una quantità intera maggiore di zero');
    if (typeof placeId !== 'string' || !placeId) return ctx.badRequest('Seleziona il magazzino');
    if (await outsideMetro(placeId)) return ctx.forbidden(METRO_ONLY);

    const [product, place] = await Promise.all([
      strapi.documents('api::product.product').findOne({ documentId, status: 'published' }),
      strapi.documents('api::place.place').findOne({ documentId: placeId }),
    ]);
    if (!product) return ctx.notFound('Prodotto non trovato');
    if (!place) return ctx.badRequest('Magazzino non trovato');

    const storages = await strapi.documents('api::storage.storage').findMany({
      status: 'published',
      filters: { product: { documentId }, place: { documentId: placeId } },
    });
    const storage = storages[0];
    if (storage) {
      await strapi.documents('api::storage.storage').update({
        documentId: storage.documentId,
        data: { quantity: (storage.quantity ?? 0) + quantity },
        status: 'published',
      });
    } else {
      await strapi.documents('api::storage.storage').create({
        data: { quantity, product: documentId, place: placeId },
        status: 'published',
      });
    }

    await strapi.documents('api::inbound.inbound').create({
      data: {
        quantity,
        unit_cost: 0,
        source: 'Aggiunta manuale da magazzino',
        received_at: new Date().toISOString().slice(0, 10),
        product: documentId,
        place: placeId,
        operator: operator.documentId,
      },
      status: 'published',
    });

    await notify(strapi, {
      type: 'warehouse.stock-added',
      category: 'warehouse',
      tone: 'success',
      title: 'Merce caricata in magazzino',
      message: `${operatorName(operator)} ha caricato ${quantity} pezzi di ${product.name} presso ${place.name}.`,
      places: [place.documentId],
      operator: operator.documentId,
    });

    ctx.status = 201;
    ctx.body = { data: { documentId, quantityAdded: quantity } };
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
        filters: { role: { $eq: 'admin-croce rossa' } },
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
        filters: { role: { $eq: 'admin-croce rossa' } },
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

    await notify(strapi, {
      type: 'request.created',
      category: 'requests',
      title: 'Nuova richiesta a Metro',
      message: `${operatorName(operator)} ha richiesto ${quantity} pezzi di ${product.name} per ${operator.place.name}.`,
      places: [operator.place.documentId],
      metro: true,
      operator: operator.documentId,
    });

    ctx.status = 201;
    ctx.body = { data: { documentId: order.documentId } };
  },
  };
});
