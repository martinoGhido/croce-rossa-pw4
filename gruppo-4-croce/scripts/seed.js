/**
 * Popola il database locale con dati fittizi ma realistici.
 *
 * Uso (con Strapi fermo, dalla cartella gruppo-4-croce):  npm run seed
 *
 * I dati sono divisi in due blocchi (magazzino e distribuzioni): ogni blocco viene
 * saltato se la sua tabella principale contiene già dei dati.
 */

const { createStrapi, compileStrapi } = require('@strapi/strapi');

const PASSWORD = 'test';
const MIN_RECORDS = 20;

const PLACES = [
  { key: 'metro', name: 'Metro - Magazzino Centrale', addres: 'Via Marcello Pucci 7, 20145 Milano' },
  { key: 'nord', name: 'Emporio Solidale Nord', addres: 'Viale Fulvio Testi 121, 20162 Milano' },
  { key: 'sud', name: 'Emporio Solidale Sud', addres: 'Via dei Missaglia 57, 20142 Milano' },
  { key: 'est', name: 'Emporio Quartiere Est', addres: 'Via Rombon 44, 20134 Milano' },
  { key: 'sanmarco', name: 'Bottega Solidale San Marco', addres: 'Via San Marco 22, 20121 Milano' },
  { key: 'centro', name: 'Punto Distribuzione Centro', addres: 'Corso di Porta Romana 61, 20122 Milano' },
];

// Stessi valori di RequestStatus nel frontend.
const STATUSES = ['pending', 'approved', 'preparing', 'delivered', 'rejected'];

// Un operatore per ruolo. `role` è il nome del ruolo senza l'eventuale virgola finale dell'enum.
const OPERATORS = [
  { key: 'superadmin', role: 'super-admin', username: 'superadmin', name: 'Alessandra', surname: 'Rinaldi', place: 'metro' },
  { key: 'adminmetro', role: 'admin-croce rossa', username: 'adminmetro', name: 'Marco', surname: 'Bianchi', place: 'metro' },
  { key: 'adminnegozio', role: 'admin-sede', username: 'adminnegozio', name: 'Giulia', surname: 'Ferrari', place: 'nord' },
  { key: 'intervistatore', role: 'intervistatore', username: 'intervistatore', name: 'Luca', surname: 'Moretti', place: 'est' },
  { key: 'operatore', role: 'operatore', username: 'operatore', name: 'Sara', surname: 'Conti', place: 'sud' },
];

// unit = pezzi per collo, unit_value = valore di un pezzo in euro.
const CATALOG = {
  'Pasta, riso e cereali': [
    ['Pasta di semola 500 g', 24, 0.89],
    ['Riso arborio 1 kg', 10, 2.19],
    ['Farina 00 1 kg', 10, 0.79],
    ['Biscotti secchi 350 g', 12, 1.29],
  ],
  'Conserve e scatolame': [
    ['Passata di pomodoro 700 g', 12, 0.99],
    ['Legumi in scatola 400 g', 24, 0.75],
    ['Tonno all\'olio di oliva 3x80 g', 24, 2.89],
    ['Pomodori pelati 400 g', 24, 0.69],
  ],
  'Latte e colazione': [
    ['Latte UHT 1 l', 12, 1.05],
    ['Caffè macinato 250 g', 20, 2.79],
    ['Zucchero semolato 1 kg', 10, 1.15],
    ['Confettura di albicocche 340 g', 12, 1.89],
  ],
  'Olio e condimenti': [
    ['Olio extravergine 1 l', 12, 7.9],
    ['Olio di semi di girasole 1 l', 12, 1.99],
    ['Sale fino 1 kg', 10, 0.39],
    ['Aceto di vino bianco 1 l', 12, 0.85],
  ],
  'Prima infanzia': [
    ['Omogeneizzato alla frutta 2x80 g', 24, 1.49],
    ['Pannolini taglia 4 (44 pz)', 4, 6.9],
    ['Latte in polvere 800 g', 6, 14.5],
    ['Biscotti prima infanzia 360 g', 12, 2.35],
  ],
  'Igiene e casa': [
    ['Sapone liquido mani 500 ml', 12, 1.59],
    ['Dentifricio 75 ml', 24, 1.19],
    ['Carta igienica 4 rotoli', 10, 1.79],
    ['Detersivo piatti 1 l', 12, 1.25],
  ],
};

// Gli acquisti hanno un costo, le donazioni no.
const SOURCES = [
  { name: 'Banco Alimentare della Lombardia', donation: true },
  { name: 'Acquisto fondi FEAD', donation: false },
  { name: 'Donazione Esselunga', donation: true },
  { name: 'Raccolta alimentare nelle scuole', donation: true },
  { name: 'Acquisto da grossista', donation: false },
  { name: 'Donazione Coop Lombardia', donation: true },
];

// Ogni prodotto può stare in un solo ordine (product.order è manyToOne): un prodotto per ordine.
const ORDERS = [
  { product: 'Pasta di semola 500 g', quantity: 80, place: 'nord', status: 'pending', mode: 'delivered', created: '2026-10-09' },
  { product: 'Latte UHT 1 l', quantity: 60, place: 'sud', status: 'pending', mode: 'withdrawn', created: '2026-10-09' },
  { product: 'Pannolini taglia 4 (44 pz)', quantity: 16, place: 'nord', status: 'pending', mode: 'delivered', created: '2026-10-08' },
  { product: 'Passata di pomodoro 700 g', quantity: 60, place: 'sud', status: 'approved', mode: 'delivered', created: '2026-10-06', decided: '2026-10-07' },
  { product: 'Legumi in scatola 400 g', quantity: 48, place: 'nord', status: 'approved', mode: 'withdrawn', created: '2026-10-06', decided: '2026-10-07' },
  { product: 'Olio extravergine 1 l', quantity: 24, place: 'sud', status: 'approved', mode: 'delivered', created: '2026-10-05', decided: '2026-10-06' },
  { product: 'Riso arborio 1 kg', quantity: 40, place: 'nord', status: 'preparing', mode: 'delivered', created: '2026-10-02', decided: '2026-10-05' },
  { product: 'Sapone liquido mani 500 ml', quantity: 36, place: 'sud', status: 'preparing', mode: 'withdrawn', created: '2026-10-01', decided: '2026-10-02' },
  { product: 'Zucchero semolato 1 kg', quantity: 50, place: 'nord', status: 'delivered', mode: 'delivered', created: '2026-09-24', decided: '2026-09-25' },
  { product: 'Omogeneizzato alla frutta 2x80 g', quantity: 72, place: 'sud', status: 'delivered', mode: 'withdrawn', created: '2026-09-22', decided: '2026-09-23' },
  { product: 'Carta igienica 4 rotoli', quantity: 40, place: 'nord', status: 'delivered', mode: 'delivered', created: '2026-09-18', decided: '2026-09-21' },
  { product: 'Latte in polvere 800 g', quantity: 30, place: 'sud', status: 'rejected', mode: 'delivered', created: '2026-09-29', decided: '2026-09-30' },
];

// Chi apre le richieste per ogni negozio.
const REQUESTER = { nord: 'adminnegozio', sud: 'operatore' };

// Giorni minimi tra due ritiri dello stesso beneficiario, per negozio.
const CONFIGS = [
  { window_days: 30, places: ['nord', 'sud', 'est', 'sanmarco'] },
  { window_days: 15, places: ['centro'] },
];

// Quantità massima di un prodotto che un negozio può chiedere a Metro in una richiesta.
// Un prodotto elencato in `products` ha la precedenza sul limite della sua categoria.
const SHOPS = ['nord', 'sud', 'est', 'sanmarco', 'centro'];
const TRANSFER_LIMITS = [
  { max_quantity: 120, categories: ['Pasta, riso e cereali', 'Conserve e scatolame'] },
  { max_quantity: 80, categories: ['Latte e colazione', 'Igiene e casa', 'Prima infanzia'] },
  { max_quantity: 40, categories: ['Olio e condimenti'] },
  { max_quantity: 24, products: ['Pannolini taglia 4 (44 pz)', 'Latte in polvere 800 g'] },
];

// I beneficiari sono anonimi: solo un codice, niente nome.
const BENEFICIARIES = [
  { code: 'BEN-0001', birth_date: '1984-03-12', family_size: 4, children_count: 2 },
  { code: 'BEN-0002', birth_date: '1957-11-02', family_size: 1, children_count: 0 },
  { code: 'BEN-0003', birth_date: '1991-06-25', family_size: 3, children_count: 1 },
  { code: 'BEN-0004', birth_date: '1978-09-08', family_size: 5, children_count: 3 },
  { code: 'BEN-0005', birth_date: '1966-01-30', family_size: 2, children_count: 0 },
  { code: 'BEN-0006', birth_date: '1995-12-14', family_size: 2, children_count: 1 },
  { code: 'BEN-0007', birth_date: '1988-04-19', family_size: 6, children_count: 4 },
  { code: 'BEN-0008', birth_date: '1949-07-05', family_size: 2, children_count: 0 },
  { code: 'BEN-0009', birth_date: '1982-10-27', family_size: 4, children_count: 2 },
  { code: 'BEN-0010', birth_date: '1999-02-03', family_size: 3, children_count: 1 },
  { code: 'BEN-0011', birth_date: '1973-08-16', family_size: 1, children_count: 0 },
  { code: 'BEN-0012', birth_date: '1990-05-22', family_size: 5, children_count: 3 },
];

// Pezzi per pacco. Nel seed ogni prodotto ha una sola riga, condivisa da tutte le
// distribuzioni che lo contengono; i ritiri registrati dallo sportello hanno righe proprie.
const PACKS = {
  base: {
    'Pasta di semola 500 g': 4,
    'Passata di pomodoro 700 g': 3,
    'Legumi in scatola 400 g': 4,
    'Latte UHT 1 l': 6,
    'Olio extravergine 1 l': 1,
  },
  family: {
    'Riso arborio 1 kg': 2,
    'Tonno all\'olio di oliva 3x80 g': 2,
    'Zucchero semolato 1 kg': 1,
    'Biscotti secchi 350 g': 2,
  },
  baby: {
    'Omogeneizzato alla frutta 2x80 g': 6,
    'Pannolini taglia 4 (44 pz)': 1,
  },
  hygiene: {
    'Carta igienica 4 rotoli': 2,
    'Sapone liquido mani 500 ml': 1,
    'Dentifricio 75 ml': 2,
  },
};

// In ordine di consegna. Un ritiro prima che sia passata la finestra del negozio genera un alert.
const DISTRIBUTIONS = [
  { beneficiary: 'BEN-0001', place: 'nord', created: '2026-09-07', delivery: '2026-09-08', packs: ['base', 'family', 'hygiene'] },
  { beneficiary: 'BEN-0002', place: 'nord', created: '2026-09-07', delivery: '2026-09-08', packs: ['base'] },
  { beneficiary: 'BEN-0004', place: 'sud', created: '2026-09-09', delivery: '2026-09-10', packs: ['base', 'family', 'hygiene'] },
  { beneficiary: 'BEN-0005', place: 'sud', created: '2026-09-09', delivery: '2026-09-10', packs: ['base'] },
  { beneficiary: 'BEN-0003', place: 'nord', created: '2026-09-10', delivery: '2026-09-11', packs: ['base', 'baby'] },
  { beneficiary: 'BEN-0007', place: 'nord', created: '2026-09-11', delivery: '2026-09-11', packs: ['base', 'family', 'baby'] },
  { beneficiary: 'BEN-0008', place: 'sud', created: '2026-09-11', delivery: '2026-09-11', packs: ['base', 'hygiene'] },
  { beneficiary: 'BEN-0006', place: 'sud', created: '2026-09-14', delivery: '2026-09-15', packs: ['base', 'baby'] },
  { beneficiary: 'BEN-0009', place: 'sud', created: '2026-09-16', delivery: '2026-09-17', packs: ['base', 'family'] },
  { beneficiary: 'BEN-0010', place: 'nord', created: '2026-09-21', delivery: '2026-09-22', packs: ['base', 'baby'] },
  { beneficiary: 'BEN-0011', place: 'sud', created: '2026-09-23', delivery: '2026-09-24', packs: ['base'] },
  { beneficiary: 'BEN-0003', place: 'sud', created: '2026-09-24', delivery: '2026-09-25', packs: ['base', 'baby'] },
  { beneficiary: 'BEN-0012', place: 'nord', created: '2026-09-25', delivery: '2026-09-25', packs: ['base', 'family', 'hygiene'] },
  { beneficiary: 'BEN-0007', place: 'nord', created: '2026-09-29', delivery: '2026-09-30', packs: ['base', 'family', 'baby'] },
  { beneficiary: 'BEN-0009', place: 'nord', created: '2026-10-05', delivery: '2026-10-06', packs: ['base', 'family', 'hygiene'] },
  { beneficiary: 'BEN-0001', place: 'nord', created: '2026-10-08', delivery: '2026-10-09', packs: ['base', 'family'] },
  { beneficiary: 'BEN-0002', place: 'nord', created: '2026-10-08', delivery: '2026-10-09', packs: ['base', 'hygiene'] },
  { beneficiary: 'BEN-0010', place: 'sud', created: '2026-10-08', delivery: '2026-10-09', packs: ['base', 'baby'] },
  { beneficiary: 'BEN-0004', place: 'sud', created: '2026-10-09', delivery: '2026-10-12', packs: ['base', 'family'] },
  { beneficiary: 'BEN-0005', place: 'sud', created: '2026-10-09', delivery: '2026-10-12', packs: ['base'] },
];

const isoDate = (date) => date.toISOString().slice(0, 10);
const italianDate = (iso) => iso.split('-').reverse().join('/');
const daysBetween = (from, to) => Math.round((new Date(to) - new Date(from)) / 86_400_000);

async function seed(strapi) {
  const blocks = [
    ['magazzino', 'api::category.category', seedWarehouse],
    ['distribuzioni', 'api::beneficiary.beneficiary', seedDistributions],
  ];
  for (const [label, uid, run] of blocks) {
    if ((await strapi.db.query(uid).count()) > 0) {
      console.log(`Blocco ${label}: dati già presenti, saltato.`);
    } else {
      await run(strapi);
    }
  }

  await topUpToMinimum(strapi);
}

async function topUpToMinimum(strapi) {
  const list = (uid, populate) => strapi.documents(uid).findMany({
    limit: 1000,
    ...(populate ? { populate } : {}),
  });
  const create = (uid, data, draftAndPublish = true) => strapi.documents(uid).create({
    data,
    ...(draftAndPublish ? { status: 'published' } : {}),
  });
  const relationId = (relation) => relation?.documentId ?? relation?.[0]?.documentId ?? null;

  let configs = await list('api::config.config');
  while (configs.length < MIN_RECORDS) {
    configs.push(await create('api::config.config', { window_days: 15 + (configs.length % 46) }));
  }

  let places = await list('api::place.place');
  const placeNames = new Set(places.map((place) => place.name));
  while (places.length < MIN_RECORDS) {
    const number = places.length + 1;
    let name = `Punto demo ${String(number).padStart(2, '0')}`;
    while (placeNames.has(name)) name += ' demo';
    const place = await create('api::place.place', {
      name,
      addres: `Via della Solidarieta ${number}, Milano`,
      config: configs[number % configs.length].documentId,
    }, false);
    places.push(place);
    placeNames.add(name);
  }

  let categories = await list('api::category.category');
  const categoryNames = new Set(categories.map((category) => category.name));
  while (categories.length < MIN_RECORDS) {
    const number = categories.length + 1;
    let name = `Categoria demo ${String(number).padStart(2, '0')}`;
    while (categoryNames.has(name)) name += ' demo';
    const category = await create('api::category.category', { name });
    categories.push(category);
    categoryNames.add(name);
  }

  let statuses = await list('api::status.status');
  const statusNames = ['pending', 'approved', 'preparing', 'delivered', 'rejected'];
  while (statuses.length < MIN_RECORDS) {
    statuses.push(await create('api::status.status', {
      name: statusNames[statuses.length % statusNames.length],
    }));
  }

  let operators = await list('api::operator.operator');
  const roleValues = strapi.contentType('api::operator.operator').attributes.role.enum;
  while (operators.length < MIN_RECORDS) {
    const number = operators.length + 1;
    const roleName = number % 2 ? 'intervistatore' : 'operatore';
    const role = roleValues.find((value) => value.replace(/,$/, '') === roleName);
    operators.push(await create('api::operator.operator', {
      username: `demo.operatore${String(number).padStart(2, '0')}`,
      email: `demo.operatore${String(number).padStart(2, '0')}@crocerossa.example`,
      password: PASSWORD,
      name: 'Operatore',
      surname: `Demo ${number}`,
      role,
      place: places[number % places.length].documentId,
    }));
  }

  let beneficiaries = await list('api::beneficiary.beneficiary');
  const beneficiaryCodes = new Set(beneficiaries.map((beneficiary) => beneficiary.code));
  let nextCode = Math.max(0, ...[...beneficiaryCodes].map((code) => Number(/^BEN-(\d+)$/.exec(code)?.[1] ?? 0))) + 1;
  while (beneficiaries.length < MIN_RECORDS) {
    let code = `BEN-${String(nextCode++).padStart(4, '0')}`;
    while (beneficiaryCodes.has(code)) code = `BEN-${String(nextCode++).padStart(4, '0')}`;
    const familySize = 1 + (beneficiaries.length % 5);
    beneficiaries.push(await create('api::beneficiary.beneficiary', {
      code,
      birth_date: `19${70 + (beneficiaries.length % 30)}-${String((beneficiaries.length % 12) + 1).padStart(2, '0')}-15`,
      family_size: familySize,
      children_count: Math.min(familySize - 1, beneficiaries.length % 3),
      place: places[beneficiaries.length % places.length].documentId,
    }));
    beneficiaryCodes.add(code);
  }

  let products = await list('api::product.product', { order: true, transfer_limit: true });
  const createProduct = async (number) => create('api::product.product', {
    name: `Prodotto demo ${String(number).padStart(3, '0')}`,
    unit: 1 + (number % 24),
    unit_value: 0.5 + (number % 20),
    category: categories[number % categories.length].documentId,
  });
  while (products.length < MIN_RECORDS) {
    products.push(await createProduct(products.length + 1));
  }

  let transferLimits = await list('api::transfer-limit.transfer-limit');
  while (transferLimits.length < MIN_RECORDS) {
    const number = transferLimits.length + 1;
    const product = await createProduct(products.length + 1);
    products.push(product);
    transferLimits.push(await create('api::transfer-limit.transfer-limit', {
      max_quantity: 20 + (number % 101),
      products: [product.documentId],
      places: places.map((place) => place.documentId),
    }));
  }

  let inbounds = await list('api::inbound.inbound');
  while (inbounds.length < MIN_RECORDS) {
    const number = inbounds.length + 1;
    inbounds.push(await create('api::inbound.inbound', {
      quantity: 10 + number,
      source: SOURCES[number % SOURCES.length].name,
      unit_cost: number % 2 ? 0 : 1.25,
      received_at: isoDate(new Date(Date.UTC(2026, 0, 1 + number))),
      product: products[number % products.length].documentId,
      place: places[0].documentId,
      operator: operators[number % operators.length].documentId,
    }));
  }

  let storages = await list('api::storage.storage', { product: true, place: true });
  const storagePairs = new Set(storages.map((storage) =>
    `${relationId(storage.product)}:${relationId(storage.place)}`,
  ));
  let storageIndex = 0;
  while (storages.length < MIN_RECORDS) {
    const product = products[storageIndex % products.length];
    const place = places[Math.floor(storageIndex / products.length) % places.length];
    storageIndex++;
    const pair = `${product.documentId}:${place.documentId}`;
    if (storagePairs.has(pair)) continue;
    const storage = await create('api::storage.storage', {
      quantity: 10 + (storageIndex % 91),
      product: product.documentId,
      place: place.documentId,
    });
    storages.push(storage);
    storagePairs.add(pair);
  }

  let orders = await list('api::order.order');
  const shops = places.filter((place) => !/metro/i.test(place.name));
  while (orders.length < MIN_RECORDS) {
    const number = orders.length + 1;
    const date = isoDate(new Date(Date.UTC(2026, 0, 1 + number)));
    const order = await create('api::order.order', {
      quantity: 10 + number,
      mode: number % 2 ? 'delivered' : 'withdrawn',
      creation_date: date,
      decidet_at: date,
      place: shops[number % shops.length].documentId,
      operator: operators[number % operators.length].documentId,
      status_id: statuses[number % statuses.length].documentId,
      decided_by: operators[0].documentId,
    });
    const product = await createProduct(products.length + 1);
    products.push(product);
    await strapi.documents('api::product.product').update({
      documentId: product.documentId,
      data: { order: order.documentId },
      status: 'published',
    });
    orders.push(order);
  }

  let distributions = await list('api::distribution.distribution');
  const createDistribution = async (number) => {
    const date = isoDate(new Date(Date.UTC(2026, 0, 1 + number)));
    return create('api::distribution.distribution', {
      created_date: date,
      delivery_date: date,
      beneficiary: beneficiaries[number % beneficiaries.length].documentId,
      place: shops[number % shops.length].documentId,
      operator: operators[number % operators.length].documentId,
    });
  };
  while (distributions.length < MIN_RECORDS) {
    distributions.push(await createDistribution(distributions.length + 1));
  }

  let distributionItems = await list('api::distribution-item.distribution-item');
  while (distributionItems.length < MIN_RECORDS) {
    const number = distributionItems.length + 1;
    distributionItems.push(await create('api::distribution-item.distribution-item', {
      quantity: 1 + (number % 8),
      product: products[number % products.length].documentId,
      distributions: [distributions[number % distributions.length].documentId],
    }));
  }

  let alerts = await list('api::alert.alert');
  let distributionsWithAlerts = await list('api::distribution.distribution', { alert: true });
  let availableDistributions = distributionsWithAlerts.filter((distribution) => !distribution.alert);
  while (alerts.length < MIN_RECORDS) {
    if (!availableDistributions.length) {
      const distribution = await createDistribution(distributions.length + 1);
      distributions.push(distribution);
      availableDistributions.push(distribution);
    }
    const distribution = availableDistributions.shift();
    const number = alerts.length + 1;
    alerts.push(await create('api::alert.alert', {
      motivation: `Segnalazione demo ${number}: verifica della distribuzione.`,
      created_date: isoDate(new Date(Date.UTC(2026, 0, 1 + number))),
      distribution: distribution.documentId,
      operator: operators[number % operators.length].documentId,
    }));
  }

  let notifications = await list('api::notification.notification');
  const notificationCategories = ['requests', 'pickups', 'beneficiaries', 'warehouse', 'staff'];
  while (notifications.length < MIN_RECORDS) {
    const number = notifications.length + 1;
    notifications.push(await create('api::notification.notification', {
      type: 'demo.activity',
      category: notificationCategories[number % notificationCategories.length],
      tone: number % 3 === 0 ? 'success' : 'info',
      title: `Attivita demo ${number}`,
      message: `Notifica dimostrativa numero ${number}.`,
      places: [places[number % places.length].documentId],
      operator: operators[number % operators.length].documentId,
    }, false));
  }

  const totals = await Promise.all([
    'api::alert.alert', 'api::beneficiary.beneficiary', 'api::category.category',
    'api::config.config', 'api::distribution.distribution', 'api::distribution-item.distribution-item',
    'api::inbound.inbound', 'api::notification.notification', 'api::operator.operator',
    'api::order.order', 'api::place.place', 'api::product.product', 'api::status.status',
    'api::storage.storage', 'api::transfer-limit.transfer-limit',
  ].map(async (uid) => [uid, (await list(uid)).length]));
  console.log('Record presenti per content type:', Object.fromEntries(totals));
}

async function seedWarehouse(strapi) {
  const create = (uid, data) => strapi.documents(uid).create({ data, status: 'published' });

  const places = {};
  for (const { key, ...data } of PLACES) {
    places[key] = (await strapi.documents('api::place.place').create({ data })).documentId;
  }

  const statuses = {};
  for (const name of STATUSES) {
    statuses[name] = (await create('api::status.status', { name })).documentId;
  }

  const roles = strapi.contentType('api::operator.operator').attributes.role.enum;
  const operators = {};
  for (const { key, role, place, ...data } of OPERATORS) {
    const operator = await create('api::operator.operator', {
      ...data,
      email: `${data.name}.${data.surname}@crocerossa.example`.toLowerCase(),
      password: PASSWORD,
      role: roles.find((value) => value.replace(/,$/, '') === role),
      place: places[place],
    });
    operators[key] = operator.documentId;
  }

  const orderByProduct = {};
  for (const order of ORDERS) {
    const decided = order.status !== 'pending';
    const created = await create('api::order.order', {
      quantity: order.quantity,
      mode: order.mode,
      creation_date: order.created,
      // decidet_at è obbligatorio: per le richieste in attesa coincide con la data di creazione.
      decidet_at: order.decided ?? order.created,
      place: places[order.place],
      operator: operators[REQUESTER[order.place]],
      status_id: statuses[order.status],
      decided_by: decided ? operators.adminmetro : null,
    });
    orderByProduct[order.product] = created.documentId;
  }

  const products = [];
  for (const [categoryName, rows] of Object.entries(CATALOG)) {
    const category = await create('api::category.category', { name: categoryName });
    for (const [name, unit, unit_value] of rows) {
      const product = await create('api::product.product', {
        name,
        unit,
        unit_value,
        category: category.documentId,
        order: orderByProduct[name] ?? null,
      });
      products.push({ documentId: product.documentId, name, unit, unit_value });
    }
  }

  // Due o tre arrivi in Metro per prodotto, a colli interi, tra agosto e inizio ottobre.
  const received = {};
  let inbounds = 0;
  for (const [index, product] of products.entries()) {
    const arrivals = 2 + (index % 2);
    for (let n = 0; n < arrivals; n++) {
      const source = SOURCES[(index + n * 2) % SOURCES.length];
      const quantity = product.unit * (8 + ((index * 3 + n * 5) % 9));
      const date = new Date(Date.UTC(2026, 7, 4 + ((index * 5 + n * 23) % 64)));
      await create('api::inbound.inbound', {
        quantity,
        source: source.name,
        unit_cost: source.donation ? 0 : Math.round(product.unit_value * 80) / 100,
        received_at: isoDate(date),
        product: product.documentId,
        place: places.metro,
        operator: operators.adminmetro,
      });
      received[product.name] = (received[product.name] ?? 0) + quantity;
      inbounds++;
    }
  }

  // Giacenze: in Metro gli arrivi meno la merce consegnata, nei negozi la merce consegnata.
  let storages = 0;
  for (const product of products) {
    const delivered = ORDERS.find((order) => order.product === product.name && order.status === 'delivered');
    await create('api::storage.storage', {
      quantity: received[product.name] - (delivered?.quantity ?? 0),
      product: product.documentId,
      place: places.metro,
    });
    storages++;
    if (delivered) {
      await create('api::storage.storage', {
        quantity: delivered.quantity,
        product: product.documentId,
        place: places[delivered.place],
      });
      storages++;
    }
  }

  console.log(
    `Creati: ${PLACES.length} place, ${STATUSES.length} status, ${OPERATORS.length} operator, ` +
      `${Object.keys(CATALOG).length} category, ${products.length} product, ${ORDERS.length} order, ` +
      `${inbounds} inbound, ${storages} storage.`,
  );
}

async function seedDistributions(strapi) {
  const create = (uid, data) => strapi.documents(uid).create({ data, status: 'published' });
  // documentId dei record del blocco magazzino, indicizzati per un loro campo.
  const idsBy = async (uid, field) => {
    const rows = await strapi.documents(uid).findMany({ fields: [field], limit: 1000 });
    return Object.fromEntries(rows.map((row) => [row[field], row.documentId]));
  };

  const placeByName = await idsBy('api::place.place', 'name');
  const places = Object.fromEntries(PLACES.map(({ key, name }) => [key, placeByName[name]]));
  const operators = await idsBy('api::operator.operator', 'username');
  const products = await idsBy('api::product.product', 'name');

  const windowDays = {};
  for (const { window_days, places: keys } of CONFIGS) {
    const config = await create('api::config.config', { window_days });
    for (const key of keys) {
      windowDays[key] = window_days;
      await strapi.documents('api::place.place').update({
        documentId: places[key],
        data: { config: config.documentId },
      });
    }
  }

  const limitFor = (name, category) =>
    TRANSFER_LIMITS.find((limit) => limit.products?.includes(name)) ??
    TRANSFER_LIMITS.find((limit) => limit.categories?.includes(category));
  for (const limit of TRANSFER_LIMITS) {
    const names = Object.entries(CATALOG).flatMap(([category, rows]) =>
      rows.map(([name]) => name).filter((name) => limitFor(name, category) === limit),
    );
    await create('api::transfer-limit.transfer-limit', {
      max_quantity: limit.max_quantity,
      products: names.map((name) => products[name]),
      places: SHOPS.map((key) => places[key]),
    });
  }

  const beneficiaries = {};
  for (const data of BENEFICIARIES) {
    beneficiaries[data.code] = (await create('api::beneficiary.beneficiary', data)).documentId;
  }

  const distributionsByProduct = {};
  const lastDelivery = {};
  let alerts = 0;
  for (const row of DISTRIBUTIONS) {
    const operator = operators[REQUESTER[row.place]];
    const distribution = await create('api::distribution.distribution', {
      created_date: row.created,
      delivery_date: row.delivery,
      beneficiary: beneficiaries[row.beneficiary],
      place: places[row.place],
      operator,
    });
    for (const name of row.packs.flatMap((pack) => Object.keys(PACKS[pack]))) {
      (distributionsByProduct[name] ??= []).push(distribution.documentId);
    }

    const previous = lastDelivery[row.beneficiary];
    const elapsed = previous && daysBetween(previous.delivery, row.delivery);
    if (previous && elapsed < windowDays[row.place]) {
      const where = PLACES.find((place) => place.key === previous.place).name;
      await create('api::alert.alert', {
        created_date: row.created,
        motivation:
          `Il beneficiario ${row.beneficiary} ha già ritirato un pacco il ${italianDate(previous.delivery)} ` +
          `presso ${where}: sono passati ${elapsed} giorni, meno dei ${windowDays[row.place]} previsti.`,
        distribution: distribution.documentId,
        operator,
      });
      alerts++;
    }
    lastDelivery[row.beneficiary] = row;
  }

  const quantities = Object.assign({}, ...Object.values(PACKS));
  for (const [name, distributions] of Object.entries(distributionsByProduct)) {
    await create('api::distribution-item.distribution-item', {
      quantity: quantities[name],
      product: products[name],
      distributions,
    });
  }

  console.log(
    `Creati: ${CONFIGS.length} config, ${TRANSFER_LIMITS.length} transfer_limit, ` +
      `${BENEFICIARIES.length} beneficiary, ${DISTRIBUTIONS.length} distribution, ` +
      `${Object.keys(distributionsByProduct).length} distribution_item, ${alerts} alert.`,
  );
}

async function main() {
  const strapi = await createStrapi(await compileStrapi()).load();
  strapi.log.level = 'error';
  try {
    await seed(strapi);
  } finally {
    await strapi.destroy();
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
