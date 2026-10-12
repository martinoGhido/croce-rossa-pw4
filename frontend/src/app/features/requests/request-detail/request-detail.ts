import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  REQUEST_MODE,
  REQUEST_STATUS,
  RequestStatus,
  ShopRequest,
  fairQuantity,
  formatDate,
  quotaOf,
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

  protected readonly request = this.store.selected;
  /** La richiesta come lista di un elemento: cambiando richiesta il pannello viene ricreato e rianimato. */
  protected readonly shown = computed(() => {
    const request = this.request();
    return request ? [request] : [];
  });

  protected readonly rows = computed(() => {
    const request = this.request();
    return (request?.products ?? []).map((product) => {
      const quota = quotaOf(product, request?.shop?.documentId);
      return {
        ...product,
        quota,
        over: quota !== null && request!.quantity > quota ? request!.quantity - quota : 0,
        short: request!.quantity > product.stock,
      };
    });
  });

  protected readonly fair = computed(() => {
    const request = this.request();
    return request ? fairQuantity(request) : 0;
  });
  protected readonly overQuota = computed(() => this.rows().filter((row) => row.over > 0).length);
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
      this.draft.set(null);
    });
  }

  protected approve(request: ShopRequest): void {
    this.store.update(request, {
      status: 'approved',
      ...(this.fair() < request.quantity ? { quantity: this.fair() } : {}),
    });
  }

  protected saveQuantity(request: ShopRequest): void {
    const quantity = this.draft();
    if (quantity === null || !Number.isInteger(quantity) || quantity < 1) {
      return;
    }
    if (quantity !== request.quantity) {
      this.store.update(request, { quantity });
    }
    this.draft.set(null);
  }
}
