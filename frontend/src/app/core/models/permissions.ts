import { Operator } from './operator';

export type Role = 'super-admin' | 'admin-croce rossa' | 'admin-sede' | 'intervistatore' | 'operatore';

export const ROLE_LABEL: Record<Role, string> = {
  'super-admin': 'Super admin',
  'admin-croce rossa': 'Admin Croce Rossa',
  'admin-sede': 'Admin sede',
  intervistatore: 'Intervistatore',
  operatore: 'Operatore',
};

export function normalizeRole(value: string | null | undefined): Role | '' {
  const role = (value ?? '').replace(/,+$/, '').trim();
  if (role === 'admin-metro') return 'admin-croce rossa';
  if (role === 'admin-negozio') return 'admin-sede';
  return role as Role | '';
}

export function roleLabel(value: string | null | undefined): string {
  const role = normalizeRole(value);
  return role ? ROLE_LABEL[role] ?? role : '';
}

const ADMINS: Role[] = ['super-admin', 'admin-croce rossa', 'admin-sede'];

/**
 * Chi può fare cosa. È la stessa tabella di `utils/permissions.ts` nel backend, che è quello
 * che decide davvero: qui serve solo a non mostrare pagine e pulsanti inutilizzabili.
 */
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
  /** Creare gli account del personale della propria sede. */
  manageStaff: ADMINS,
  /** Vedere l'andamento generale e aprire nuovi negozi. */
  viewDashboard: ['super-admin'],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Ruolo dell'operatore senza la virgola finale che i valori hanno nell'enum di Strapi. */
export function roleOf(operator: Operator | null): Role | '' {
  return normalizeRole(operator?.role);
}

export function can(operator: Operator | null, permission: Permission): boolean {
  return (PERMISSIONS[permission] as string[]).includes(roleOf(operator));
}
