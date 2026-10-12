export type NotificationCategory = 'requests' | 'pickups' | 'beneficiaries' | 'warehouse';
export type NotificationTone = 'info' | 'success' | 'warning';

export const NOTIFICATION_CATEGORY: Record<NotificationCategory, string> = {
  requests: 'Richieste',
  pickups: 'Ritiri',
  beneficiaries: 'Beneficiari',
  warehouse: 'Magazzino',
};

/** Tono grafico (vedi `$tones`) per ogni tipo di notifica. */
export const NOTIFICATION_TONE: Record<NotificationTone, string> = {
  info: 'blue',
  success: 'green',
  warning: 'amber',
};

export interface AppNotification {
  documentId: string;
  type: string;
  category: NotificationCategory;
  tone: NotificationTone;
  title: string;
  message: string;
  /** Istante dell'azione, in formato ISO. */
  createdAt: string;
  /** Chi ha compiuto l'azione. */
  operator: string | null;
  /** Nomi delle sedi a cui l'azione si riferisce. */
  places: string[];
}

const dayKey = (date: Date): string => date.toDateString();

/** "Oggi", "Ieri" oppure il giorno per esteso. */
export function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayKey(date) === dayKey(today)) return 'Oggi';
  if (dayKey(date) === dayKey(yesterday)) return 'Ieri';
  const label = date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}
