import type { Core } from '@strapi/strapi';
import { seedDevelopmentData } from './seed-development-data';

const LEGACY_OPERATOR_ROLES = [
  { legacy: ['admin-metro', 'admin-metro,', 'admin-croce rossa,'], current: 'admin-croce rossa' },
  { legacy: ['admin-negozio', 'admin-negozio,', 'admin-sede,'], current: 'admin-sede' },
] as const;

async function migrateOperatorRoles(strapi: Core.Strapi): Promise<void> {
  for (const { legacy, current } of LEGACY_OPERATOR_ROLES) {
    await strapi.db.query('api::operator.operator').updateMany({
      where: { role: { $in: [...legacy] } } as any,
      data: { role: current },
    });
  }
}

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await migrateOperatorRoles(strapi);

    if (process.env.NODE_ENV === 'development') {
      await seedDevelopmentData(strapi);
    }
  },
};
