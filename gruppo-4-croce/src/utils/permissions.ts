/**
 * Chi può fare cosa. È l'unico punto in cui i permessi sono elencati: i controller
 * chiedono `can(operatore, 'azione')` invece di confrontare i ruoli a mano.
 * Il frontend ha la stessa tabella in core/models/permissions.ts, ma solo per nascondere
 * ciò che non serve: il controllo che conta è questo.
 */

import type { Core } from '@strapi/strapi';

export type Role = 'super-admin' | 'admin-croce rossa' | 'admin-sede' | 'intervistatore' | 'operatore';

const ADMINS: Role[] = ['super-admin', 'admin-croce rossa', 'admin-sede'];

export const PERMISSIONS = {
  /** Approvare, rifiutare e far avanzare le richieste che Metro riceve dai negozi. */
  manageRequests: ['super-admin', 'admin-croce rossa'],
  /** Mandare a Metro una richiesta di merce per il proprio negozio. */
  createRequests: ['admin-sede'],
  viewRequests: ADMINS,
  /**
   * Solo gli intervistatori registrano nuovi beneficiari: controllano loro i dati,
   * e l'iscrizione è attiva subito, senza verifica di un amministratore.
   */
  registerBeneficiaries: ['intervistatore'],
  /** Consegnare la merce ai beneficiari. */
  registerPickups: [...ADMINS, 'intervistatore', 'operatore'],
  /** Gestire le schede anagrafiche dei beneficiari. */
  manageBeneficiaries: [...ADMINS, 'intervistatore'],
  /** Attivare le iscrizioni rimaste in attesa da prima che la verifica venisse tolta. */
  verifyBeneficiaries: [...ADMINS, 'intervistatore'],
  /** Vedere il magazzino, esclusi gli intervistatori. */
  viewWarehouse: [...ADMINS, 'operatore'],
  /** Creare, modificare ed eliminare i prodotti e caricare merce nel magazzino di Metro. */
  manageWarehouse: ['super-admin', 'admin-croce rossa'],
  /** Creare gli account del personale, nei limiti di `staffOptions`. */
  manageStaff: ADMINS,
  /** Vedere l'andamento generale e aprire nuovi negozi. */
  viewDashboard: ['super-admin'],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Ruolo dell'operatore senza la virgola finale che i valori hanno nell'enum di Strapi. */
export const roleOf = (operator: any): Role | '' => (operator?.role ?? '').replace(/,+$/, '').trim();

export const can = (operator: any, permission: Permission): boolean =>
  (PERMISSIONS[permission] as string[]).includes(roleOf(operator));

/** L'operatore collegato, con la sua sede e la finestra dei ritiri. */
export const currentOperator = (strapi: Core.Strapi, ctx: any): Promise<any> =>
  strapi.documents('api::operator.operator').findOne({
    documentId: ctx.state.operatorDocumentId,
    status: 'published',
    populate: { place: { populate: { config: true } } },
  });

/** Il magazzino centrale: è la sede degli operatori admin-croce rossa. */
export const metroPlace = async (strapi: Core.Strapi): Promise<any> => {
  const admins: any[] = await strapi.documents('api::operator.operator').findMany({
    status: 'published',
    filters: { role: { $startsWith: 'admin-croce rossa' } } as any,
    populate: { place: true },
  });
  return admins.find((admin) => admin.place)?.place ?? null;
};

export interface StaffOption {
  role: Role;
  /** Sedi in cui l'operatore può creare un account con quel ruolo. */
  places: { documentId: string; name: string }[];
}

/**
 * Account che un operatore può creare e in quali sedi.
 * - Super admin: tutti i tipi di admin (quelli di negozio in qualsiasi negozio) e,
 *   solo per Metro, intervistatori e operatori. Il personale dei negozi spetta ai loro admin.
 * - Admin Croce Rossa: intervistatori e operatori di Metro.
 * - Admin sede: intervistatori e operatori della propria sede.
 */
export function staffOptions(operator: any, metro: any, places: any[]): StaffOption[] {
  const pick = (list: any[]) =>
    list.filter(Boolean).map((place) => ({ documentId: place.documentId, name: place.name }));
  const atMetro = pick([metro]);
  const shops = pick(places.filter((place) => place.documentId !== metro?.documentId));

  switch (roleOf(operator)) {
    case 'super-admin':
      return [
        { role: 'super-admin', places: atMetro },
        { role: 'admin-croce rossa', places: atMetro },
        { role: 'admin-sede', places: shops },
        { role: 'intervistatore', places: atMetro },
        { role: 'operatore', places: atMetro },
      ];
    case 'admin-croce rossa':
      return [
        { role: 'intervistatore', places: atMetro },
        { role: 'operatore', places: atMetro },
      ];
    case 'admin-sede': {
      const own = pick([operator.place]);
      return [
        { role: 'intervistatore', places: own },
        { role: 'operatore', places: own },
      ];
    }
    default:
      return [];
  }
}
