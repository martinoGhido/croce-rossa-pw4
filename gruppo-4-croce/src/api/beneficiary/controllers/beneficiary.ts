/**
 * beneficiary controller
 */

import { factories } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';

const UID = 'api::beneficiary.beneficiary';

// Chi può approvare un'iscrizione in attesa.
const VERIFIER_ROLES = ['super-admin', 'admin-metro', 'admin-negozio'];

const CODE_PATTERN = /^BEN-(\d+)$/;

// I valori dell'enum dei ruoli hanno una virgola finale: la togliamo prima di confrontarli.
const roleOf = (operator: any): string => (operator?.role ?? '').replace(/,+$/, '').trim();
const today = (): string => new Date().toISOString().slice(0, 10);
const isCount = (value: unknown, min: number): value is number =>
  Number.isInteger(value) && (value as number) >= min;

export default factories.createCoreController(UID, ({ strapi }) => {
  const drafts = (): Promise<any[]> => strapi.documents(UID).findMany({ status: 'draft', sort: 'code' });
  const publishedIds = async (): Promise<Set<string>> => {
    const rows = await strapi.documents(UID).findMany({ status: 'published', fields: ['code'] });
    return new Set(rows.map((row) => row.documentId));
  };

  // Un'iscrizione è in attesa finché la scheda resta in bozza: verificarla significa pubblicarla.
  // Un beneficiario è segnalato se almeno uno dei suoi ritiri ha generato un alert.
  const toBeneficiary = (beneficiary: any, verified: boolean, distributions: any[]) => {
    const last = distributions.reduce(
      (latest, current) => (!latest || current.delivery_date > latest.delivery_date ? current : latest),
      null,
    );
    const alerts = distributions.filter((distribution) => distribution.alert).length;
    return {
      documentId: beneficiary.documentId,
      code: beneficiary.code,
      birthDate: beneficiary.birth_date,
      familySize: beneficiary.family_size ?? null,
      childrenCount: beneficiary.children_count ?? null,
      registeredAt: beneficiary.createdAt,
      status: !verified ? 'pending' : alerts ? 'flagged' : 'active',
      // Il negozio è quello dell'ultimo ritiro: la scheda non è legata a una sede.
      shop: last?.place?.name ?? null,
      lastDelivery: last?.delivery_date ?? null,
      deliveries: distributions.length,
      alerts,
    };
  };

  return {
    // Tutto ciò che serve alla pagina dei beneficiari, in una sola chiamata.
    async registry(ctx) {
      const [beneficiaries, verified, distributions] = await Promise.all([
        drafts(),
        publishedIds(),
        strapi.documents('api::distribution.distribution').findMany({
          status: 'published',
          populate: { beneficiary: true, place: true, alert: true },
        }) as Promise<any[]>,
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
      };
    },

    // Registra una nuova iscrizione, che resta in attesa di verifica.
    async register(ctx) {
      const { birthDate, familySize, childrenCount } = ctx.request.body ?? {};

      if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate > today()) {
        return ctx.badRequest('La data di nascita non è valida');
      }
      if (!isCount(familySize, 1)) {
        return ctx.badRequest('Il nucleo familiare deve avere almeno un componente');
      }
      if (!isCount(childrenCount, 0) || childrenCount >= familySize) {
        return ctx.badRequest('I minori devono essere meno dei componenti del nucleo');
      }

      // Il codice anonimo prosegue la numerazione esistente.
      const numbers = (await drafts()).map((row) => Number(CODE_PATTERN.exec(row.code)?.[1] ?? 0));
      const code = `BEN-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`;

      const created = await strapi.documents(UID).create({
        data: { code, birth_date: birthDate, family_size: familySize, children_count: childrenCount },
      });

      const operator: any = await strapi.documents('api::operator.operator').findOne({
        documentId: ctx.state.operatorDocumentId,
        status: 'published',
        populate: { place: true },
      });
      await notify(strapi, {
        type: 'beneficiary.registered',
        category: 'beneficiaries',
        title: 'Nuova iscrizione da verificare',
        message: `${operatorName(operator)} ha registrato il beneficiario ${code}: nucleo di ${familySize}, ${childrenCount === 1 ? '1 minore' : childrenCount + ' minori'}.`,
        places: [operator?.place?.documentId],
        operator: operator?.documentId,
      });

      ctx.status = 201;
      ctx.body = { beneficiary: toBeneficiary(created, false, []) };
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

      if (!VERIFIER_ROLES.includes(roleOf(operator))) {
        return ctx.forbidden('Solo gli amministratori possono verificare le iscrizioni');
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
