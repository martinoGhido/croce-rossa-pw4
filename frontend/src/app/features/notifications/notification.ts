export type NotificationCategory = 'requests' | 'pickups' | 'beneficiaries' | 'warehouse' | 'staff';
export type NotificationTone = 'info' | 'success' | 'warning';

/** Nome e icona (tracciato SVG su una griglia 24×24) di ogni tipo di notifica. */
export const NOTIFICATION_CATEGORY: Record<NotificationCategory, { label: string; icon: string }> = {
  requests: { label: 'Richieste', icon: 'M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h6' },
  pickups: { label: 'Ritiri', icon: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM8 12l3 3 5-6' },
  beneficiaries: {
    label: 'Beneficiari',
    icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.1a4 4 0 0 1 0 7.8M22 21c0-3-1.5-5-4-5.7',
  },
  warehouse: { label: 'Magazzino', icon: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8' },
  staff: {
    label: 'Personale',
    icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  },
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

export function isToday(iso: string): boolean {
  return dayKey(new Date(iso)) === dayKey(new Date());
}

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

/** Tempo trascorso in parole per le notifiche recenti, altrimenti l'ora. */
export function relativeTime(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'Adesso';
  if (minutes < 60) return minutes === 1 ? '1 minuto fa' : `${minutes} minuti fa`;
  const hours = Math.floor(minutes / 60);
  if (hours < 6 && isToday(iso)) return hours === 1 ? '1 ora fa' : `${hours} ore fa`;
  return timeOf(iso);
}

/** Iniziali per il cerchietto dell'operatore, ad esempio "GF". */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}
