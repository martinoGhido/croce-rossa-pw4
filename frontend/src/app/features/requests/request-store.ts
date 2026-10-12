import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '@core/services/api';
import { Auth } from '@core/services/auth';
import { Observable, map, tap } from 'rxjs';
import {
  NewRequest,
  RequestProduct,
  RequestStatus,
  RequestsPayload,
  Shop,
  ShopRequest,
} from './request';

export const PAGE_SIZE = 8;

// Chi gestisce Metro vede e decide le richieste di tutti i negozi; gli altri solo quelle del proprio.
const METRO_ROLES = ['super-admin', 'admin-metro'];

/** Stato della pagina delle richieste, condiviso tra elenco, dettaglio e modulo. */
@Injectable()
export class RequestStore {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);

  private readonly all = signal<ShopRequest[]>([]);
  private readonly allShops = signal<Shop[]>([]);

  readonly freeProducts = signal<RequestProduct[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly query = signal('');
  readonly shopFilter = signal('');
  readonly tab = signal<RequestStatus | 'all'>('all');
  readonly page = signal(1);
  readonly selectedId = signal<string | null>(null);

  // Nell'enum di Strapi i ruoli hanno una virgola finale.
  private readonly role = computed(() => (this.auth.operator()?.role ?? '').replace(/,$/, ''));
  readonly canDecide = computed(() => METRO_ROLES.includes(this.role()));
  /** Negozio dell'operatore, se può vedere solo quello. */
  readonly ownShop = computed(() => (this.canDecide() ? null : (this.auth.operator()?.place ?? null)));

  readonly shops = this.allShops.asReadonly();

  readonly requests = computed(() => {
    const own = this.ownShop();
    return own ? this.all().filter((request) => request.shop?.documentId === own.documentId) : this.all();
  });

  /** Richieste che rispettano ricerca e negozio, prima del filtro per stato. */
  private readonly searched = computed(() => {
    const query = this.query().trim().toLowerCase();
    const shop = this.shopFilter();
    return this.requests().filter(
      (request) =>
        (!shop || request.shop?.documentId === shop) &&
        (!query ||
          [request.code, request.shop?.name ?? '', ...request.products.map((product) => product.name)]
            .join(' ')
            .toLowerCase()
            .includes(query)),
    );
  });

  readonly counts = computed(() => {
    const counts: Record<string, number> = { all: this.searched().length };
    for (const request of this.searched()) {
      counts[request.status] = (counts[request.status] ?? 0) + 1;
    }
    return counts;
  });

  readonly filtered = computed(() => {
    const tab = this.tab();
    return tab === 'all' ? this.searched() : this.searched().filter((request) => request.status === tab);
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  // Dopo un filtro la pagina corrente può non esistere più.
  readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  readonly pageRows = computed(() => {
    const start = (this.currentPage() - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });

  readonly selected = computed(
    () => this.requests().find((request) => request.documentId === this.selectedId()) ?? null,
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.fetch().subscribe({
      next: () => {
        if (!this.selected()) {
          this.selectedId.set(this.requests()[0]?.documentId ?? null);
        }
      },
      error: (response: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.message(response));
      },
    });
  }

  setQuery(query: string): void {
    this.query.set(query);
    this.page.set(1);
  }

  setShopFilter(shop: string): void {
    this.shopFilter.set(shop);
    this.page.set(1);
  }

  setTab(tab: RequestStatus | 'all'): void {
    this.tab.set(tab);
    this.page.set(1);
  }

  peopleOf(request: ShopRequest): number {
    return this.shops().find((shop) => shop.documentId === request.shop?.documentId)?.people ?? 0;
  }

  /** Cambia quantità e/o stato di una richiesta, poi ricarica i dati (le giacenze possono cambiare). */
  update(request: ShopRequest, changes: { status?: RequestStatus; quantity?: number }): void {
    this.saving.set(true);
    this.error.set('');
    this.api
      .put(`requests/${request.documentId}`, { ...changes, operator: this.auth.operator()?.documentId })
      .subscribe({
        next: () => this.load(),
        error: (response: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(this.message(response));
        },
      });
  }

  /** Crea una richiesta e la seleziona. L'errore, già leggibile, arriva a chi chiama. */
  create(request: NewRequest): Observable<void> {
    return this.api
      .post<{ request: ShopRequest }>('requests', {
        ...request,
        operator: this.auth.operator()?.documentId,
      })
      .pipe(
        tap({
          next: ({ request: created }) => {
            this.selectedId.set(created.documentId);
            this.setTab('all');
            this.load();
          },
        }),
        map(() => undefined),
      );
  }

  message(response: HttpErrorResponse): string {
    return (
      response.error?.error?.message ??
      (response.status === 0
        ? 'Impossibile contattare il server, riprova più tardi'
        : 'Si è verificato un errore, riprova')
    );
  }

  private fetch(): Observable<RequestsPayload> {
    return this.api.get<RequestsPayload>('requests').pipe(
      tap((payload) => {
        this.all.set(payload.requests);
        this.allShops.set(payload.shops);
        this.freeProducts.set(payload.products);
        this.loading.set(false);
        this.saving.set(false);
        this.error.set('');
      }),
    );
  }
}
