export type RequestStatus = 'pending' | 'approved' | 'preparing' | 'delivered' | 'rejected';

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: string }> = {
  pending: { label: 'In attesa', tone: 'amber' },
  approved: { label: 'Approvata', tone: 'green' },
  preparing: { label: 'In preparazione', tone: 'blue' },
  delivered: { label: 'Consegnata', tone: 'slate' },
  rejected: { label: 'Rifiutata', tone: 'red' },
};
