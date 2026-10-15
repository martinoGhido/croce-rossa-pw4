import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '@core/services/api';
import { can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';
import { CountUp } from '@shared/directives/count-up';
import { BeneficiaryDesk } from './beneficiary-desk/beneficiary-desk';
import { Arrival, DeskOverview, LOW_STOCK, formatDate, piecesOf } from './desk';

const MODES: Record<Arrival['mode'], string> = {
  delivered: 'Consegna al negozio',
  withdrawn: 'Ritiro in Metro',
};

const EMPTY: DeskOverview = {
  shop: null,
  today: { pickups: 0, people: 0 },
  arrivals: [],
  stock: [],
  recent: [],
};

/** Pagina iniziale: lo sportello con cui l'operatore lavora durante l'apertura del negozio. */
@Component({
  imports: [BeneficiaryDesk, CountUp, RouterLink],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly api = inject(Api);

  protected readonly operator = inject(Auth).operator;
  protected readonly formatDate = formatDate;
  protected readonly piecesOf = piecesOf;
  protected readonly modes = MODES;
  protected readonly lowStock = LOW_STOCK;
  protected readonly today = new Date().toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  protected readonly overview = signal<DeskOverview>(EMPTY);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  /** Ordine di cui si sta registrando l'arrivo. */
  protected readonly receiving = signal<string | null>(null);

  protected readonly shop = computed(() => this.overview().shop);
  /** Chi lavora a Metro spedisce la merce: non ha arrivi da seguire. */
  protected readonly showArrivals = computed(() => !!this.shop() && !this.shop()!.isMetro);
  protected readonly canRegister = computed(() => can(this.operator(), 'registerBeneficiaries'));
  protected readonly canRegisterPickups = computed(() => can(this.operator(), 'registerPickups'));
  protected readonly canViewWarehouse = computed(() => can(this.operator(), 'viewWarehouse'));
  /** Ordini che il negozio può segnare come arrivati, prima degli altri. */
  protected readonly arrivals = computed(() =>
    [...this.overview().arrivals].sort((a, b) => b.status.localeCompare(a.status)),
  );
  protected readonly lowStockCount = computed(
    () => this.overview().stock.filter((row) => row.quantity <= LOW_STOCK).length,
  );
  /** Giacenze del negozio, dalle più scarse. */
  protected readonly stock = computed(() =>
    [...this.overview().stock].sort((a, b) => a.quantity - b.quantity),
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.get<DeskOverview>('desk').subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
        this.receiving.set(null);
        this.error.set('');
      },
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  /** Conferma l'arrivo della merce: la giacenza passa da Metro al negozio. */
  protected receive(arrival: Arrival): void {
    this.receiving.set(arrival.documentId);
    this.api.put(`desk/orders/${arrival.documentId}/receive`, {}).subscribe({
      next: () => this.load(),
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  private fail(response: HttpErrorResponse): void {
    this.loading.set(false);
    this.receiving.set(null);
    this.error.set(
      response.error?.error?.message ??
        (response.status === 0
          ? 'Impossibile contattare il server, riprova più tardi'
          : 'Si è verificato un errore, riprova'),
    );
  }
}
