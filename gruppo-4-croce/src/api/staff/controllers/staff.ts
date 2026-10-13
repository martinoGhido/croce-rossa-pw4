/**
 * staff controller: gli account del personale, come li vede la pagina "Personale".
 * Chi può creare cosa è deciso da `staffOptions` in utils/permissions.
 */

import type { Core } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { createOperator, operatorProblem, readOperator } from '../../../utils/operators';
import { can, currentOperator, metroPlace, roleOf, staffOptions } from '../../../utils/permissions';

const UID = 'api::operator.operator';

export default ({ strapi }: { strapi: Core.Strapi }) => {
  // Ciò che serve per decidere cosa l'operatore può vedere e creare.
  const context = async (ctx: any) => {
    const [operator, metro, places] = await Promise.all([
      currentOperator(strapi, ctx),
      metroPlace(strapi),
      strapi.documents('api::place.place').findMany({ sort: 'name' }) as Promise<any[]>,
    ]);
    return { operator, metro, options: staffOptions(operator, metro, places) };
  };

  const toMember = (member: any) => ({
    documentId: member.documentId,
    username: member.username,
    email: member.email,
    name: operatorName(member),
    role: roleOf(member),
    place: member.place?.name ?? null,
  });

  return {
    async list(ctx: any) {
      const { operator, metro, options } = await context(ctx);
      if (!can(operator, 'manageStaff')) return ctx.forbidden('Non puoi gestire il personale');

      const everyone: any[] = await strapi.documents(UID).findMany({
        status: 'published',
        sort: ['surname', 'name'],
        populate: { place: true },
      });
      // Il super admin vede tutti gli admin e il personale di Metro; gli altri admin il
      // personale della propria sede. Il personale di un negozio lo vede solo il suo admin.
      const ownPlace = roleOf(operator) === 'super-admin' ? metro : operator.place;
      const visible = everyone.filter(
        (member) =>
          (!!ownPlace && member.place?.documentId === ownPlace.documentId) ||
          (roleOf(operator) === 'super-admin' && roleOf(member).includes('admin')),
      );

      ctx.body = { staff: visible.map(toMember), options };
    },

    async create(ctx: any) {
      const { operator, options } = await context(ctx);
      const { role, place } = ctx.request.body ?? {};

      // Il ruolo e la sede devono essere tra quelli che questo operatore può assegnare.
      const allowed = options
        .find((option) => option.role === role)
        ?.places.find((option) => option.documentId === place);
      if (!allowed) {
        return ctx.forbidden('Non puoi creare un account con questo ruolo in questa sede');
      }

      const account = readOperator(ctx.request.body);
      const problem = await operatorProblem(strapi, account);
      if (problem) return ctx.badRequest(problem);

      const created = await createOperator(strapi, account, role, allowed.documentId);
      await notify(strapi, {
        type: 'staff.created',
        category: 'staff',
        title: 'Nuovo account creato',
        message: `${operatorName(operator)} ha creato l'account di ${operatorName(account)} (${role}) per ${allowed.name}.`,
        places: [allowed.documentId],
        operator: operator.documentId,
      });

      ctx.status = 201;
      ctx.body = { member: toMember({ ...created, ...account, role, place: allowed }) };
    },
  };
};
