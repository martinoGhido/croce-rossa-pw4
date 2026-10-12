import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api } from '@core/services/api';

interface ReservationProduct {
  documentId: string;
  name: string;
  category: string;
  stock: number;
}

interface ShopOrder {
  documentId: string;
  createdAt: string;
  quantity: number;
  mode: 'delivered' | 'withdrawn';
  status: string;
  products: Array<{ documentId: string; name: string }>;
}

interface ShopOrdersResponse {
  data: {
    shop: { documentId: string; name: string };
    orders: ShopOrder[];
    products: ReservationProduct[];
  };
}

@Component({
  imports: [RouterLink],
  selector: 'app-orders',
  styleUrl: './orders.scss',
  templateUrl: './orders.html',
})
export class Orders {
  private readonly api = inject(Api);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly shopName = signal('');
  protected readonly orders = signal<ShopOrder[]>([]);
  protected readonly products = signal<ReservationProduct[]>([]);
  protected readonly selectedProductId = signal('');
  protected readonly quantity = signal(1);
  protected readonly mode = signal<'delivered' | 'withdrawn'>('delivered');
  protected readonly selectedProduct = computed(() =>
    this.products().find((product) => product.documentId === this.selectedProductId()) ?? null,
  );

  constructor() {
    this.route.queryParamMap.subscribe((params) => {
      const productId = params.get('product');
      if (productId) this.selectedProductId.set(productId);
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.get<ShopOrdersResponse>('shop-orders').subscribe({
      next: ({ data }) => {
        this.shopName.set(data.shop.name);
        this.orders.set(data.orders ?? []);
        this.products.set(data.products ?? []);
        if (!this.products().some((product) => product.documentId === this.selectedProductId())) {
          this.selectedProductId.set(this.products()[0]?.documentId ?? '');
        }
        this.loading.set(false);
      },
      error: (response) => {
        this.error.set(response.error?.error?.message ?? 'Non è stato possibile caricare le ordinazioni.');
        this.loading.set(false);
      },
    });
  }

  protected reserve(event: SubmitEvent): void {
    event.preventDefault();
    const product = this.selectedProduct();
    if (!product) {
      this.error.set('Seleziona un prodotto disponibile.');
      return;
    }
    if (!Number.isInteger(this.quantity()) || this.quantity() < 1 || this.quantity() > product.stock) {
      this.error.set(`Inserisci una quantità tra 1 e ${product.stock}.`);
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api.post('shop-orders', {
      product: product.documentId,
      quantity: this.quantity(),
      mode: this.mode(),
    }).subscribe({
      next: () => {
        this.saving.set(false);
        this.quantity.set(1);
        this.load();
      },
      error: (response) => {
        this.saving.set(false);
        this.error.set(response.error?.error?.message ?? 'Non è stato possibile prenotare il prodotto.');
      },
    });
  }

  protected modeLabel(mode: ShopOrder['mode']): string {
    return mode === 'withdrawn' ? 'Ritiro in Metro' : 'Consegna al negozio';
  }

  protected statusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'In attesa',
      approved: 'Approvata',
      preparing: 'In preparazione',
      delivered: 'Consegnata',
      rejected: 'Rifiutata',
    };
    return labels[status] ?? status;
  }

  protected productNames(order: ShopOrder): string {
    return order.products.map((product) => product.name).join(', ') || 'Prodotto non indicato';
  }

  protected formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('it-IT').format(date);
  }
}
