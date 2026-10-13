import type { Core } from '@strapi/strapi';

const uid = {
  alert: 'api::alert.alert',
  beneficiary: 'api::beneficiary.beneficiary',
  category: 'api::category.category',
  config: 'api::config.config',
  distribution: 'api::distribution.distribution',
  distributionItem: 'api::distribution-item.distribution-item',
  inbound: 'api::inbound.inbound',
  operator: 'api::operator.operator',
  order: 'api::order.order',
  place: 'api::place.place',
  product: 'api::product.product',
  status: 'api::status.status',
  storage: 'api::storage.storage',
  transferLimit: 'api::transfer-limit.transfer-limit',
} as const;

type ContentUid = (typeof uid)[keyof typeof uid];
type SeedRecord = Record<string, unknown>;
type SeedDocument = { documentId: string; username?: string; code?: string; name?: string };
type SeedDocumentService = {
  findMany(options?: { fields?: string[]; status?: 'published' }): Promise<SeedDocument[]>;
  create(options: { data: SeedRecord; status?: 'published' }): Promise<SeedDocument>;
};

async function ensureThree(
  strapi: Core.Strapi,
  contentUid: ContentUid,
  samples: SeedRecord[],
  draftAndPublish = true,
): Promise<SeedDocument[]> {
  const documents = strapi.documents(contentUid) as unknown as SeedDocumentService;
  const uniqueField = contentUid === uid.operator ? 'username' : contentUid === uid.beneficiary ? 'code' : undefined;
  const existing = await documents.findMany({
    fields: ['documentId', ...(uniqueField ? [uniqueField] : [])],
    ...(draftAndPublish ? { status: 'published' as const } : {}),
  });
  const missing = Math.max(0, 3 - existing.length);
  const created: SeedDocument[] = [];
  const availableSamples = uniqueField
    ? samples.filter((sample) => !existing.some((document) => document[uniqueField] === sample[uniqueField]))
    : samples;

  for (const data of availableSamples.slice(0, missing)) {
    created.push(await documents.create({
      data,
      ...(draftAndPublish ? { status: 'published' as const } : {}),
    }));
  }

  return [...existing, ...created];
}

async function ensurePlaces(strapi: Core.Strapi, samples: SeedRecord[]): Promise<SeedDocument[]> {
  const documents = strapi.documents(uid.place) as unknown as SeedDocumentService;
  const existing = await documents.findMany({ fields: ['documentId', 'name'] });
  const names = new Set(existing.map((place) => place.name));

  for (const data of samples) {
    if (names.has(data.name as string)) continue;
    existing.push(await documents.create({ data }));
    names.add(data.name as string);
  }

  return existing;
}

const connect = (documentId: string) => ({ connect: [documentId] });

export async function seedDevelopmentData(strapi: Core.Strapi): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const configs = await ensureThree(strapi, uid.config, [
    { window_days: 30 },
    { window_days: 45 },
    { window_days: 60 },
  ]);
  const places = await ensurePlaces(strapi, [
    { name: 'Croce Rossa - Centro', addres: 'Via Roma 10', config: connect(configs[0].documentId) },
    { name: 'Croce Rossa - Nord', addres: 'Via Milano 24', config: connect(configs[1].documentId) },
    { name: 'Croce Rossa - Sud', addres: 'Piazza Garibaldi 5', config: connect(configs[2].documentId) },
  ]);
  const categories = await ensureThree(strapi, uid.category, [
    { name: 'Alimentari' },
    { name: 'Igiene personale' },
    { name: 'Prima infanzia' },
  ]);
  const statuses = await ensureThree(strapi, uid.status, [
    { name: 'pending' },
    { name: 'approved' },
    { name: 'preparing' },
  ]);
  const operators = await ensureThree(strapi, uid.operator, [
    { username: 'demo.operatore1', email: 'operatore1@example.invalid', name: 'Giulia', surname: 'Rossi', place: connect(places[0].documentId) },
    { username: 'demo.operatore2', email: 'operatore2@example.invalid', name: 'Marco', surname: 'Bianchi', place: connect(places[1].documentId) },
    { username: 'demo.operatore3', email: 'operatore3@example.invalid', name: 'Sara', surname: 'Verdi', place: connect(places[2].documentId) },
  ]);
  const beneficiaries = await ensureThree(strapi, uid.beneficiary, [
    { code: 'DEMO-001', birth_date: '1985-04-12', family_size: 3, children_count: 1 },
    { code: 'DEMO-002', birth_date: '1990-09-23', family_size: 4, children_count: 2 },
    { code: 'DEMO-003', birth_date: '1978-01-08', family_size: 2, children_count: 0 },
  ]);
  const transferLimits = await ensureThree(strapi, uid.transferLimit, [
    { max_quantity: 10 },
    { max_quantity: 15 },
    { max_quantity: 20 },
  ]);
  const products = await ensureThree(strapi, uid.product, [
    { name: 'Pasta integrale', unit: 1, unit_value: 1, category: connect(categories[0].documentId), transfer_limit: connect(transferLimits[0].documentId) },
    { name: 'Sapone neutro', unit: 1, unit_value: 1, category: connect(categories[1].documentId), transfer_limit: connect(transferLimits[1].documentId) },
    { name: 'Omogeneizzato alla frutta', unit: 1, unit_value: 1, category: connect(categories[2].documentId), transfer_limit: connect(transferLimits[2].documentId) },
  ]);
  await ensureThree(strapi, uid.storage, [
    { quantity: 48, product: connect(products[0].documentId), place: connect(places[0].documentId) },
    { quantity: 26, product: connect(products[1].documentId), place: connect(places[1].documentId) },
    { quantity: 0, product: connect(products[2].documentId), place: connect(places[2].documentId) },
  ]);
  const inbounds = await ensureThree(strapi, uid.inbound, [
    { quantity: 48, unit_cost: 0, source: 'Donazione demo', received_at: today, product: connect(products[0].documentId), place: connect(places[0].documentId), operator: connect(operators[0].documentId) },
    { quantity: 26, unit_cost: 0, source: 'Donazione demo', received_at: yesterday, product: connect(products[1].documentId), place: connect(places[1].documentId), operator: connect(operators[1].documentId) },
    { quantity: 12, unit_cost: 0, source: 'Donazione demo', received_at: today, product: connect(products[2].documentId), place: connect(places[2].documentId), operator: connect(operators[2].documentId) },
  ]);
  const distributionItems = await ensureThree(strapi, uid.distributionItem, [
    { quantity: 2, product: connect(products[0].documentId) },
    { quantity: 1, product: connect(products[1].documentId) },
    { quantity: 3, product: connect(products[2].documentId) },
  ]);
  const distributions = await ensureThree(strapi, uid.distribution, [
    { delivery_date: today, created_date: today, beneficiary: connect(beneficiaries[0].documentId), place: connect(places[0].documentId), operator: connect(operators[0].documentId), distribution_items: connect(distributionItems[0].documentId) },
    { delivery_date: yesterday, created_date: yesterday, beneficiary: connect(beneficiaries[1].documentId), place: connect(places[1].documentId), operator: connect(operators[1].documentId), distribution_items: connect(distributionItems[1].documentId) },
    { delivery_date: today, created_date: today, beneficiary: connect(beneficiaries[2].documentId), place: connect(places[2].documentId), operator: connect(operators[2].documentId), distribution_items: connect(distributionItems[2].documentId) },
  ]);

  await ensureThree(strapi, uid.alert, [
    { motivation: 'Verificare la disponibilità dei prodotti per la prossima distribuzione.', created_date: today, operator: connect(operators[0].documentId), distribution: connect(distributions[0].documentId) },
    { motivation: 'Confermare il ritiro presso il punto di distribuzione.', created_date: yesterday, operator: connect(operators[1].documentId), distribution: connect(distributions[1].documentId) },
    { motivation: 'Aggiornare la disponibilità dei prodotti per neonati.', created_date: today, operator: connect(operators[2].documentId), distribution: connect(distributions[2].documentId) },
  ]);
  await ensureThree(strapi, uid.order, [
    { quantity: 8, mode: 'delivered', decidet_at: today, creation_date: today, place: connect(places[0].documentId), operator: connect(operators[0].documentId), status_id: connect(statuses[2].documentId), decided_by: connect(operators[0].documentId) },
    { quantity: 5, mode: 'withdrawn', decidet_at: yesterday, creation_date: yesterday, place: connect(places[1].documentId), operator: connect(operators[1].documentId), status_id: connect(statuses[1].documentId), decided_by: connect(operators[1].documentId) },
    { quantity: 3, mode: 'delivered', decidet_at: today, creation_date: today, place: connect(places[2].documentId), operator: connect(operators[2].documentId), status_id: connect(statuses[0].documentId), decided_by: connect(operators[2].documentId) },
  ]);

  strapi.log.info('Dati demo di sviluppo verificati: almeno tre record per ogni content type applicativo.');
}