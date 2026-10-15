export type BeneficiaryStatus = 'active' | 'pending' | 'flagged';

export const BENEFICIARY_STATUS: Record<BeneficiaryStatus, { label: string; tone: string }> = {
  active: { label: 'Attivo', tone: 'green' },
  pending: { label: 'In attesa', tone: 'amber' },
  flagged: { label: 'Segnalato', tone: 'red' },
};

export interface BeneficiaryPlace {
  documentId: string;
  name: string;
}

export interface Beneficiary {
  documentId: string;
  /** Codice anonimo: i beneficiari non hanno nome. */
  code: string;
  birthDate: string | null;
  familySize: number | null;
  childrenCount: number | null;
  placeId: string;
  /** Data e ora dell'iscrizione, in formato ISO. */
  registeredAt: string;
  status: BeneficiaryStatus;
  /** Sede affiliata o, se manca, negozio dell'ultimo ritiro. */
  shop: string | null;
  lastDelivery: string | null;
  deliveries: number;
  alerts: number;
  /** Segnalazione più recente, con il motivo da mostrare. */
  lastAlert: BeneficiaryAlert | null;
}

export interface BeneficiaryAlert {
  date: string;
  shop: string | null;
  motivation: string;
}

export interface NewBeneficiary {
  birthDate: string;
  place: string;
  familySize: number;
  childrenCount: number;
  /** L'intervistatore conferma di aver controllato i dati: l'iscrizione è subito attiva. */
  checked: boolean;
}

/** Da `2026-10-09` a `09/10/2026`. */
export function formatDate(date: string | null): string {
  return date ? date.slice(0, 10).split('-').reverse().join('/') : '—';
}

/** Data e ora locali di un istante ISO, ad esempio `09/10/2026 08:21`. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ageOf(beneficiary: Beneficiary): number | null {
  if (!beneficiary.birthDate) {
    return null;
  }
  const birth = new Date(beneficiary.birthDate);
  const now = new Date();
  const hadBirthday =
    now.getMonth() > birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
  return now.getFullYear() - birth.getFullYear() - (hadBirthday ? 0 : 1);
}

/** Ad esempio "4 persone, 2 minori". */
export function familyOf(beneficiary: Beneficiary): string {
  const { familySize, childrenCount } = beneficiary;
  if (!familySize) {
    return '—';
  }
  const people = familySize === 1 ? '1 persona' : `${familySize} persone`;
  const children = childrenCount === 1 ? '1 minore' : `${childrenCount} minori`;
  return childrenCount ? `${people}, ${children}` : people;
}
