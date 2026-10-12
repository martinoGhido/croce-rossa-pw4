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
  /** Massimo richiedibile in una richiesta e negozi a cui si applica. */
  limit: { max: number; places: string[] } | null;
}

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
  place: string;
  product: string;
  quantity: number;
  mode: RequestMode;
}

/** Quota di un prodotto per un negozio, o `null` se non ha limiti. */
export function quotaOf(product: RequestProduct, shopId: string | undefined): number | null {
  return product.limit && shopId && product.limit.places.includes(shopId) ? product.limit.max : null;
}

/** Quantità massima che rispetta la quota di tutti i prodotti della richiesta. */
export function fairQuantity(request: ShopRequest): number {
  const quotas = request.products
    .map((product) => quotaOf(product, request.shop?.documentId))
    .filter((quota) => quota !== null);
  return Math.min(request.quantity, ...quotas);
}

export function isOverQuota(request: ShopRequest): boolean {
  return fairQuantity(request) < request.quantity;
}

export function totalPieces(request: ShopRequest): number {
  return request.quantity * Math.max(request.products.length, 1);
}

/** Da `2026-10-09` a `09/10/2026`. */
export function formatDate(date: string | null): string {
  return date ? date.split('-').reverse().join('/') : '';
}
