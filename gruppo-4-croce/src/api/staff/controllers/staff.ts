/**
 * staff controller: gli account del personale, come li vede la pagina "Personale".
 * Chi può creare cosa è deciso da `staffOptions` in utils/permissions.
 */

import type { Core } from '@strapi/strapi';
import { notify, operatorName } from '../../../utils/notify';
import { createOperator, operatorProblem, operatorUpdateProblem, readOperator } from '../../../utils/operators';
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

  const canEditMember = (operator: any, member: any, metro: any): boolean => {
    const actorRole = roleOf(operator);
    if (actorRole === 'super-admin') return true;
    if (!['admin-croce rossa', 'admin-sede'].includes(actorRole)) return false;
    if (!['intervistatore', 'operatore'].includes(roleOf(member))) return false;
    const allowedPlace = actorRole === 'admin-croce rossa' ? metro : operator?.place;
    return !!allowedPlace && member.place?.documentId === allowedPlace.documentId;
  };

  const toMember = (member: any, editable = false) => ({
    documentId: member.documentId,
    username: member.username,
    email: member.email,
    name: operatorName(member),
    firstName: member.name ?? '',
    surname: member.surname ?? '',
    role: roleOf(member),
    place: member.place?.name ?? null,
    placeId: member.place?.documentId ?? '',
    editable,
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
      const actorRole = roleOf(operator);
      const ownPlace = actorRole === 'admin-croce rossa' ? metro : operator.place;
      const visible = everyone.filter(
        (member) => actorRole === 'super-admin' || (!!ownPlace && member.place?.documentId === ownPlace.documentId),
      );

      ctx.body = { staff: visible.map((member) => toMember(member, canEditMember(operator, member, metro))), options };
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

    async update(ctx: any) {
      const { operator, metro, options } = await context(ctx);
      if (!can(operator, 'manageStaff')) return ctx.forbidden('Non puoi gestire il personale');

      const member = await strapi.documents(UID).findOne({
        documentId: ctx.params.documentId,
        status: 'published',
        populate: { place: true },
      });
      if (!member) return ctx.notFound('Account non trovato');
      if (!canEditMember(operator, member, metro)) {
        return ctx.forbidden('Non puoi modificare questo account');
      }

      const input = ctx.request.body ?? {};
      const role = typeof input.role === 'string' ? input.role : roleOf(member);
      const placeId = typeof input.place === 'string' ? input.place : member.place?.documentId ?? '';
      const selectedPlace = placeId
        ? await strapi.documents('api::place.place').findOne({ documentId: placeId })
        : null;
      if (placeId && !selectedPlace) return ctx.badRequest('Sede non trovata');

      if (roleOf(operator) === 'super-admin') {
        const roles: string[] = (strapi.contentType(UID).attributes as any).role.enum;
        if (!roles.some((value) => roleOf({ role: value }) === roleOf({ role }))) {
          return ctx.badRequest('Ruolo non valido');
        }
      } else {
        const allowed = options
          .find((option) => option.role === role)
          ?.places.some((place) => place.documentId === placeId);
        if (!allowed) return ctx.forbidden('Non puoi assegnare questo ruolo o questa sede');
      }

      const account = readOperator({
        name: input.name ?? member.name,
        surname: input.surname ?? member.surname,
        username: input.username ?? member.username,
        email: input.email ?? member.email,
        password: typeof input.password === 'string' ? input.password : '',
      });
      const problem = await operatorUpdateProblem(strapi, account, member.documentId);
      if (problem) return ctx.badRequest(problem);

      const roles: string[] = (strapi.contentType(UID).attributes as any).role.enum;
      const roleValue = roles.find((value) => roleOf({ role: value }) === roleOf({ role }));
      const data: Record<string, unknown> = {
        name: account.name,
        surname: account.surname,
        username: account.username,
        email: account.email,
        role: roleValue,
        place: selectedPlace?.documentId ?? null,
      };
      if (account.password) data.password = account.password;

      const updated = await strapi.documents(UID).update({
        documentId: member.documentId,
        data: data as any,
        status: 'published',
        populate: { place: true },
      });
      if (!updated) return ctx.notFound('Account non trovato');

      ctx.body = { member: toMember(updated, true) };
    },

    async remove(ctx: any) {
      const { operator, metro } = await context(ctx);
      if (!can(operator, 'manageStaff')) return ctx.forbidden('Non puoi gestire il personale');

      const member = await strapi.documents(UID).findOne({
        documentId: ctx.params.documentId,
        status: 'published',
        populate: { place: true },
      });
      if (!member) return ctx.notFound('Account non trovato');
      if (!canEditMember(operator, member, metro)) {
        return ctx.forbidden('Non puoi eliminare questo account');
      }

      const deleted = await strapi.documents(UID).delete({ documentId: member.documentId });
      if (!deleted) return ctx.notFound('Account non trovato');
      ctx.body = { data: { documentId: member.documentId, deleted: true } };
    },
  };
};
