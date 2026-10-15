export type RequestStatus = 'pending' | 'approved' | 'preparing' | 'delivered' | 'rejected';

export const REQUEST_STATUS: Record<RequestStatus, { label: string; plural: string; tone: string }> = {
  pending: { label: 'In attesa', plural: 'In attesa', tone: 'amber' },
  approved: { label: 'Approvata', plural: 'Approvate', tone: 'green' },
  preparing: { label: 'In preparazione', plural: 'In preparazione', tone: 'blue' },
  delivered: { label: 'Consegnata', plural: 'Consegnate', tone: 'slate' },
  rejected: { label: 'Rifiutata', plural: 'Rifiutate', tone: 'red' },
};

export type RequestMode = 'delivered' | 'withdrawn';

export const REQUEST_MODE: Record<RequestMode, string> = {
  delivered: 'Consegna al negozio',
  withdrawn: 'Ritiro in Metro',
};

export interface RequestProduct {
  documentId: string;
  name: string;
  /** Pezzi disponibili in Metro. */
  stock: number;
}

/** Stati in cui Metro può ancora cambiare i pezzi di una richiesta. */
export const EDITABLE_STATUSES: RequestStatus[] = ['pending', 'approved', 'preparing'];

export interface Shop {
  documentId: string;
  name: string;
  people: number;
}

export interface ShopRequest {
  documentId: string;
  code: string;
  createdDate: string | null;
  /** Pezzi richiesti per ogni prodotto. */
  quantity: number;
  mode: RequestMode;
  status: RequestStatus;
  shop: { documentId: string; name: string } | null;
  operator: string | null;
  decidedBy: string | null;
  decidedDate: string | null;
  products: RequestProduct[];
}

export interface RequestsPayload {
  requests: ShopRequest[];
  shops: Shop[];
  /** Prodotti che non sono ancora in nessuna richiesta. */
  products: RequestProduct[];
}

export interface NewRequest {
  product: string;
  quantity: number;
  mode: RequestMode;
}

export function totalPieces(request: ShopRequest): number {
  return request.quantity * Math.max(request.products.length, 1);
}

/** Da `2026-10-09` a `09/10/2026`. */
export function formatDate(date: string | null): string {
  return date ? date.split('-').reverse().join('/') : '';
}
