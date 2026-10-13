/** Stati di una richiesta, nell'ordine in cui avanza. */
export const ORDER_STATUSES = ['pending', 'approved', 'preparing', 'delivered', 'rejected'] as const;

// Nomi con cui gli stati possono essere stati salvati a mano dal pannello di Strapi.
const ALIASES: Record<string, string> = {
  'in attesa': 'pending',
  approvato: 'approved',
  approvata: 'approved',
  'in preparazione': 'preparing',
  completato: 'delivered',
  completata: 'delivered',
  consegnato: 'delivered',
  consegnata: 'delivered',
  rifiutato: 'rejected',
  rifiutata: 'rejected',
};

/** Riporta il nome di uno stato alla sua forma standard; senza stato una richiesta è in attesa. */
export const canonicalStatus = (status: unknown): string => {
  if (typeof status !== 'string' || !status.trim()) return 'pending';
  const normalized = status.trim().toLocaleLowerCase('it');
  return ALIASES[normalized] ?? normalized;
};
