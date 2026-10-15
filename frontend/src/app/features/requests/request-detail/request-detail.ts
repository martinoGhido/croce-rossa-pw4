import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  EDITABLE_STATUSES,
  REQUEST_MODE,
  REQUEST_STATUS,
  RequestStatus,
  ShopRequest,
  formatDate,
} from '../request';
import { RequestStore } from '../request-store';

// Passo successivo di una richiesta già approvata.
const NEXT_STEP: Partial<Record<RequestStatus, { status: RequestStatus; label: string }>> = {
  approved: { status: 'preparing', label: 'Metti in preparazione' },
  preparing: { status: 'delivered', label: 'Segna come consegnata' },
};

@Component({
  selector: 'app-request-detail',
  styleUrl: './request-detail.scss',
  templateUrl: './request-detail.html',
})
export class RequestDetail {
  protected readonly store = inject(RequestStore);

  protected readonly statuses = REQUEST_STATUS;
  protected readonly modes = REQUEST_MODE;
  protected readonly formatDate = formatDate;

  protected readonly collapsed = signal(false);
  /** Quantità in modifica, o `null` se non si sta modificando. */
  protected readonly draft = signal<number | null>(null);
  /** Motivazione della modifica, mandata all'admin del negozio con la notifica. */
  protected readonly reason = signal('');

  protected readonly request = this.store.selected;
  /** La richiesta come lista di un elemento: cambiando richiesta il pannello viene ricreato e rianimato. */
  protected readonly shown = computed(() => {
    const request = this.request();
    return request ? [request] : [];
  });

  protected readonly rows = computed(() => {
    const request = this.request();
    return (request?.products ?? []).map((product) => ({
      ...product,
      short: request!.quantity > product.stock,
    }));
  });

  protected readonly editable = computed(() =>
    EDITABLE_STATUSES.includes(this.request()?.status ?? 'delivered'),
  );
  /** La merce in Metro non basta: conta finché la richiesta non è uscita dal magazzino. */
  protected readonly shortage = computed(
    () =>
      ['pending', 'approved', 'preparing'].includes(this.request()?.status ?? '') &&
      this.rows().some((row) => row.short),
  );
  protected readonly nextStep = computed(() => NEXT_STEP[this.request()?.status ?? 'pending']);

  constructor() {
    // Cambiando richiesta si abbandona la modifica in corso.
    effect(() => {
      this.store.selectedId();
      this.cancelEdit();
    });
  }

  protected startEdit(request: ShopRequest): void {
    this.draft.set(request.quantity);
    this.reason.set('');
  }

  protected cancelEdit(): void {
    this.draft.set(null);
    this.reason.set('');
  }

  protected saveQuantity(request: ShopRequest): void {
    const quantity = this.draft();
    if (quantity === null || !Number.isInteger(quantity) || quantity < 1) {
      return;
    }
    if (quantity !== request.quantity) {
      const reason = this.reason().trim();
      this.store.update(request, { quantity, ...(reason ? { reason } : {}) });
    }
    this.cancelEdit();
  }
}
