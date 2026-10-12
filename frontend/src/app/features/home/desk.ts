export interface PickupItem {
  name: string;
  quantity: number;
}

export interface Pickup {
  documentId: string;
  date: string;
  shop: string | null;
  /** Codice del beneficiario. */
  beneficiary: string | null;
  items: PickupItem[];
  /** Motivo della segnalazione, se il ritiro è stato segnalato. */
  alert: string | null;
}

export interface DeskBeneficiary {
  documentId: string;
  code: string;
  birthDate: string | null;
  familySize: number | null;
  childrenCount: number | null;
  /** `false` finché l'iscrizione non è stata verificata: non può ritirare. */
  verified: boolean;
  pickups: number;
  alerts: number;
  /** Giorni dall'ultimo ritiro, `null` se non ha mai ritirato. */
  daysSince: number | null;
  /** Giorni minimi tra due ritiri nel negozio dell'operatore. */
  windowDays: number;
  /** Un ritiro oggi sarebbe in anticipo e verrebbe segnalato. */
  early: boolean;
  nextDate: string | null;
  /** Ultimi ritiri, dal più recente. */
  history: Pickup[];
}

/** Prodotto consigliato per un beneficiario, con i motivi da mostrare all'operatore. */
export interface Suggestion {
  /** documentId del prodotto. */
  product: string;
  name: string;
  quantity: number;
  reasons: string[];
}

export interface StockRow {
  documentId: string;
  name: string;
  category: string;
  quantity: number;
}

export interface Arrival {
  documentId: string;
  status: 'approved' | 'preparing';
  createdDate: string | null;
  quantity: number;
  mode: 'delivered' | 'withdrawn';
  products: string[];
}

export interface DeskOverview {
  /** Sede su cui lavora l'operatore, `null` se non ne ha una. */
  shop: { documentId: string; name: string; windowDays: number } | null;
  /** Sedi tra cui può scegliere il super admin; vuoto per gli altri ruoli. */
  places: { documentId: string; name: string }[];
  today: { pickups: number; people: number };
  arrivals: Arrival[];
  stock: StockRow[];
  recent: Pickup[];
}

/** Sotto questa quantità un prodotto è considerato in esaurimento. */
export const LOW_STOCK = 10;

/** Aggiunge al percorso la sede scelta dal super admin; per gli altri ruoli vale la propria. */
export function withPlace(path: string, place: string): string {
  return place ? `${path}?place=${encodeURIComponent(place)}` : path;
}

/** Da `2026-10-09` a `09/10/2026`. */
export function formatDate(date: string | null): string {
  return date ? date.slice(0, 10).split('-').reverse().join('/') : '—';
}

export function daysAgo(days: number | null): string {
  if (days === null) return 'mai';
  if (days === 0) return 'oggi';
  return days === 1 ? 'ieri' : `${days} giorni fa`;
}

export function piecesOf(pickup: Pickup): number {
  return pickup.items.reduce((sum, item) => sum + item.quantity, 0);
}

export function ageOf(birthDate: string | null): number | null {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  const now = new Date();
  const hadBirthday =
    now.getMonth() > birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
  return now.getFullYear() - birth.getFullYear() - (hadBirthday ? 0 : 1);
}
