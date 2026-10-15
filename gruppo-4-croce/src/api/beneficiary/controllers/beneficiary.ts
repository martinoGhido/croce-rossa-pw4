/**
 * beneficiary controller
 */

import { factories } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { can, currentOperator, metroPlace } from '../../../utils/permissions';

const UID = 'api::beneficiary.beneficiary';

const CODE_PATTERN = /^BEN-(\d+)$/;

const today = (): string => new Date().toISOString().slice(0, 10);
const isCount = (value: unknown, min: number): value is number =>
  Number.isInteger(value) && (value as number) >= min;

const inputProblem = (data: any): string | null => {
  if (typeof data.birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.birthDate) || data.birthDate > today()) {
    return 'La data di nascita non è valida';
  }
  if (!isCount(data.familySize, 1)) {
    return 'Il nucleo familiare deve avere almeno un componente';
  }
  if (!isCount(data.childrenCount, 0) || data.childrenCount >= data.familySize) {
    return 'I minori devono essere meno dei componenti del nucleo';
  }
  if (typeof data.place !== 'string' || !data.place) {
    return 'Seleziona la sede affiliata';
  }
  return null;
};

export default factories.createCoreController(UID, ({ strapi }) => {
  const drafts = (): Promise<any[]> =>
    strapi.documents(UID).findMany({ status: 'draft', sort: 'code', populate: { place: true } });
  const publishedIds = async (): Promise<Set<string>> => {
    const rows = await strapi.documents(UID).findMany({ status: 'published', fields: ['code'] });
    return new Set(rows.map((row) => row.documentId));
  };

  // Un'iscrizione è in attesa finché la scheda resta in bozza: verificarla significa pubblicarla.
  // Un beneficiario è segnalato se almeno uno dei suoi ritiri ha generato un alert.
  const toBeneficiary = (beneficiary: any, verified: boolean, distributions: any[]) => {
    const latestFirst = [...distributions].sort((a, b) =>
      `${b.delivery_date} ${b.createdAt}`.localeCompare(`${a.delivery_date} ${a.createdAt}`),
    );
    const last = latestFirst[0] ?? null;
    const alerted = latestFirst.flatMap((distribution) => {
      const motivation = distribution.alert?.motivation?.match(
        /^(Il beneficiario .+? ha già ritirato un pacco il \d{2}\/\d{2}\/\d{4}(?: presso .+?)?: sono passati \d+ giorni, meno dei \d+ previsti\.)/,
      )?.[1];
      return distribution.alert?.beneficiary_visible !== false && motivation
        ? [{ distribution, motivation }]
        : [];
    });
    const alerts = alerted.length;
    return {
      documentId: beneficiary.documentId,
      code: beneficiary.code,
      birthDate: beneficiary.birth_date,
      familySize: beneficiary.family_size ?? null,
      childrenCount: beneficiary.children_count ?? null,
      placeId: beneficiary.place?.documentId ?? '',
      registeredAt: beneficiary.createdAt,
      status: !verified ? 'pending' : alerts ? 'flagged' : 'active',
      shop: beneficiary.place?.name ?? last?.place?.name ?? null,
      lastDelivery: last?.delivery_date ?? null,
      deliveries: distributions.length,
      alerts,
      // La segnalazione più recente, con il motivo: deve essere sempre leggibile.
      lastAlert: alerted[0]
        ? {
            date: alerted[0].distribution.delivery_date,
            shop: alerted[0].distribution.place?.name ?? null,
            motivation: alerted[0].motivation,
          }
        : null,
    };
  };

  const distributionsOf = (filters: any = {}): Promise<any[]> =>
    strapi.documents('api::distribution.distribution').findMany({
      status: 'published',
      filters,
      populate: { beneficiary: true, place: true, alert: true },
    }) as Promise<any[]>;

  return {
    // Tutto ciò che serve alla pagina dei beneficiari, in una sola chiamata.
    async registry(ctx) {
      const [beneficiaries, verified, distributions, places, metro] = await Promise.all([
        drafts(),
        publishedIds(),
        distributionsOf(),
        strapi.documents('api::place.place').findMany({ sort: 'name' }) as Promise<any[]>,
        metroPlace(strapi),
      ]);

      const byBeneficiary = new Map<string, any[]>();
      for (const distribution of distributions) {
        const id = distribution.beneficiary?.documentId;
        if (id) byBeneficiary.set(id, [...(byBeneficiary.get(id) ?? []), distribution]);
      }

      ctx.body = {
        beneficiaries: beneficiaries.map((beneficiary) =>
          toBeneficiary(
            beneficiary,
            verified.has(beneficiary.documentId),
            byBeneficiary.get(beneficiary.documentId) ?? [],
          ),
        ),
        places: places
          .filter((place) => place.documentId !== metro?.documentId)
          .map((place) => ({ documentId: place.documentId, name: place.name })),
      };
    },

    // Una sola scheda, per la pagina di dettaglio.
    async show(ctx) {
      const { documentId } = ctx.params;
      const [beneficiary, published, distributions] = await Promise.all([
        strapi.documents(UID).findOne({ documentId, status: 'draft', populate: { place: true } }),
        strapi.documents(UID).findOne({ documentId, status: 'published', fields: ['documentId'] }),
        distributionsOf({ beneficiary: { documentId } }),
      ]);
      if (!beneficiary) return ctx.notFound('Beneficiario non trovato');

      ctx.body = { beneficiary: toBeneficiary(beneficiary, !!published, distributions) };
    },

    // Registra una nuova iscrizione: l'intervistatore ha già controllato i dati, quindi è subito attiva.
    async register(ctx) {
      const { birthDate, familySize, childrenCount, place, checked } = ctx.request.body ?? {};

      const operator = await currentOperator(strapi, ctx);
      if (!can(operator, 'registerBeneficiaries')) {
        return ctx.forbidden('Solo gli intervistatori possono iscrivere i beneficiari');
      }

      const problem = inputProblem({ birthDate, familySize, childrenCount, place });
      if (problem) return ctx.badRequest(problem);
      if (checked !== true) return ctx.badRequest('Conferma di aver verificato i dati del beneficiario');

      const [placeRecord, metro] = await Promise.all([
        strapi.documents('api::place.place').findOne({ documentId: place }),
        metroPlace(strapi),
      ]);
      if (!placeRecord || placeRecord.documentId === metro?.documentId) {
        return ctx.badRequest('La sede affiliata selezionata non è valida');
      }

      // Il codice anonimo prosegue la numerazione esistente.
      const numbers = (await drafts()).map((row) => Number(CODE_PATTERN.exec(row.code)?.[1] ?? 0));
      const code = `BEN-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`;

      const created = await strapi.documents(UID).create({
        data: {
          code,
          birth_date: birthDate,
          family_size: familySize,
          children_count: childrenCount,
          place: placeRecord.documentId,
        },
        status: 'published',
      });

      await notify(strapi, {
        type: 'beneficiary.registered',
        category: 'beneficiaries',
        tone: 'success',
        title: 'Nuovo beneficiario iscritto',
        message: `${operatorName(operator)} ha iscritto il beneficiario ${code}: nucleo di ${familySize}, ${childrenCount === 1 ? '1 minore' : childrenCount + ' minori'}. Può già ritirare.`,
        places: [placeRecord.documentId],
        operator: operator?.documentId,
      });

      ctx.status = 201;
      ctx.body = { beneficiary: toBeneficiary({ ...created, place: placeRecord }, true, []) };
    },

    async update(ctx) {
      const operator = await currentOperator(strapi, ctx);
      if (!can(operator, 'manageBeneficiaries')) {
        return ctx.forbidden('Non puoi modificare i beneficiari');
      }

      const { documentId } = ctx.params;
      const body = ctx.request.body ?? {};
      const problem = inputProblem(body);
      if (problem) return ctx.badRequest(problem);

      const [beneficiary, published, placeRecord, metro] = await Promise.all([
        strapi.documents(UID).findOne({ documentId, status: 'draft' }),
        strapi.documents(UID).findOne({ documentId, status: 'published', fields: ['documentId'] }),
        strapi.documents('api::place.place').findOne({ documentId: body.place }),
        metroPlace(strapi),
      ]);
      if (!beneficiary) return ctx.notFound('Beneficiario non trovato');
      if (!placeRecord || placeRecord.documentId === metro?.documentId) {
        return ctx.badRequest('La sede affiliata selezionata non è valida');
      }

      const updated = await strapi.documents(UID).update({
        documentId,
        data: {
          birth_date: body.birthDate,
          family_size: body.familySize,
          children_count: body.childrenCount,
          place: placeRecord.documentId,
        },
        status: published ? 'published' : 'draft',
      });

      await notify(strapi, {
        type: 'beneficiary.updated',
        category: 'beneficiaries',
        title: 'Scheda beneficiario aggiornata',
        message: `${operatorName(operator)} ha aggiornato la scheda ${beneficiary.code}.`,
        places: [placeRecord.documentId],
        operator: operator?.documentId,
      });

      ctx.body = { beneficiary: toBeneficiary(updated, !!published, []) };
    },

    async remove(ctx) {
      const operator = await currentOperator(strapi, ctx);
      if (!can(operator, 'manageBeneficiaries')) {
        return ctx.forbidden('Non puoi eliminare i beneficiari');
      }

      const { documentId } = ctx.params;
      const beneficiary: any = await strapi.documents(UID).findOne({
        documentId,
        status: 'draft',
        populate: { place: true },
      });
      if (!beneficiary) return ctx.notFound('Beneficiario non trovato');

      await strapi.documents(UID).delete({ documentId });
      await notify(strapi, {
        type: 'beneficiary.deleted',
        category: 'beneficiaries',
        tone: 'warning',
        title: 'Beneficiario eliminato',
        message: `${operatorName(operator)} ha eliminato la scheda ${beneficiary.code}.`,
        // Lo deve sapere la sede a cui il beneficiario era affiliato, oltre a quella di chi elimina.
        places: [beneficiary.place?.documentId, operator?.place?.documentId],
        operator: operator?.documentId,
      });

      ctx.body = { data: { documentId, deleted: true } };
    },

    async verify(ctx) {
      const { documentId } = ctx.params;

      const [operator, beneficiary] = await Promise.all([
        strapi.documents('api::operator.operator').findOne({
          documentId: ctx.state.operatorDocumentId,
          status: 'published',
          populate: { place: true },
        }) as Promise<any>,
        strapi.documents(UID).findOne({ documentId, status: 'draft' }),
      ]);

      if (!can(operator, 'verifyBeneficiaries')) {
        return ctx.forbidden('Non puoi attivare le iscrizioni');
      }
      if (!beneficiary) return ctx.notFound('Beneficiario non trovato');

      await strapi.documents(UID).publish({ documentId });

      await notify(strapi, {
        type: 'beneficiary.verified',
        category: 'beneficiaries',
        tone: 'success',
        title: 'Iscrizione verificata',
        message: `${operatorName(operator)} ha verificato l'iscrizione di ${beneficiary.code}: ora può ritirare.`,
        places: [operator?.place?.documentId],
        operator: operator?.documentId,
      });

      ctx.body = { beneficiary: toBeneficiary(beneficiary, true, []) };
    },
  };
});
