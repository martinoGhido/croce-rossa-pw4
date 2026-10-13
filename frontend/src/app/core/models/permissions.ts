import { Operator } from './operator';

export type Role = 'super-admin' | 'admin-metro' | 'admin-negozio' | 'intervistatore' | 'operatore';

export const ROLE_LABEL: Record<Role, string> = {
  'super-admin': 'Super admin',
  'admin-metro': 'Admin Metro',
  'admin-negozio': 'Admin negozio',
  intervistatore: 'Intervistatore',
  operatore: 'Operatore',
};

const ADMINS: Role[] = ['super-admin', 'admin-metro', 'admin-negozio'];

/**
 * Chi può fare cosa. È la stessa tabella di `utils/permissions.ts` nel backend, che è quello
 * che decide davvero: qui serve solo a non mostrare pagine e pulsanti inutilizzabili.
 */
export const PERMISSIONS = {
  /** Approvare, rifiutare e far avanzare le richieste che Metro riceve dai negozi. */
  manageRequests: ['super-admin', 'admin-metro'],
  /** Mandare a Metro una richiesta di merce per il proprio negozio. */
  createRequests: ['admin-negozio'],
  viewRequests: ADMINS,
  /** Solo gli intervistatori possono registrare nuovi beneficiari. */
  registerBeneficiaries: ['intervistatore'],
  /** Cercare e filtrare i beneficiari. */
  filterBeneficiaries: ['intervistatore'],
  /** Registrare ritiri nelle sedi di negozio. */
  registerPickups: ['admin-negozio', 'operatore'],
  /** Gestire le schede anagrafiche dei beneficiari. */
  manageBeneficiaries: [...ADMINS, 'intervistatore'],
  verifyBeneficiaries: ADMINS,
  /** Vedere il magazzino, esclusi gli intervistatori. */
  viewWarehouse: [...ADMINS, 'operatore'],
  /** Creare, modificare ed eliminare i prodotti e caricare merce nel magazzino di Metro. */
  manageWarehouse: ['super-admin', 'admin-metro'],
  /** Creare gli account del personale della propria sede. */
  manageStaff: ADMINS,
  /** Vedere l'andamento generale e aprire nuovi negozi. */
  viewDashboard: ['super-admin'],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Ruolo dell'operatore senza la virgola finale che i valori hanno nell'enum di Strapi. */
export function roleOf(operator: Operator | null): Role | '' {
  return (operator?.role ?? '').replace(/,+$/, '').trim() as Role | '';
}

export function can(operator: Operator | null, permission: Permission): boolean {
  return (PERMISSIONS[permission] as string[]).includes(roleOf(operator));
}
