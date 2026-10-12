import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Auth } from '@core/services/auth';
import { Api } from '@core/services/api';
import { CountUp } from '@shared/directives/count-up';

type Tone = 'green' | 'blue' | 'red';

interface Movement {
  id: string;
  sortValue: number;
  date: string;
  time: string;
  tone: Tone;
  type: string;
  product: string;
  quantity: number;
  person: string;
  operator: string;
}

interface DashboardData {
  products: Product[];
  beneficiaries: Beneficiary[];
  distributions: Distribution[];
  inbounds: Inbound[];
}

interface DashboardResponse { data: DashboardData }

interface Entity {
  id: number;
  documentId?: string;
  createdAt?: string;
}

type Relation<T> = T | { data: T | null } | null | undefined;
type RelationList<T> = T[] | { data: T[] | null } | null | undefined;

interface Product extends Entity {
  name: string;
  storages?: RelationList<Storage>;
}

interface Storage extends Entity {
  quantity: number;
}

interface Beneficiary extends Entity {
  code: string;
}

interface Operator extends Entity {
  name?: string;
  surname?: string;
  username?: string;
}

interface DistributionItem extends Entity {
  quantity: number;
  product?: Relation<Product>;
}

interface Distribution extends Entity {
  delivery_date?: string;
  beneficiary?: Relation<Beneficiary>;
  operator?: Relation<Operator>;
  distribution_items?: RelationList<DistributionItem>;
}

interface Inbound extends Entity {
  quantity: number;
  received_at?: string;
  product?: Relation<Product>;
  operator?: Relation<Operator>;
}

interface SearchResult {
  id: string;
  kind: string;
  label: string;
  detail: string;
}

@Component({
  selector: 'app-home',
  imports: [CountUp, DecimalPipe],
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly api = inject(Api);
  protected readonly operator = inject(Auth).operator;

  protected readonly filters = ['Tutti', 'Prodotti', 'Codice beneficiario'];
  protected readonly activeFilter = signal(this.filters[0]);
  protected readonly searchTerm = signal('');
  protected readonly searchExecuted = signal(false);
  protected readonly loading = signal(true);
  protected readonly hasLoadError = signal(false);
  protected readonly totalProducts = signal(0);
  protected readonly availableProducts = signal(0);
  protected readonly beneficiaryCount = signal(0);
  protected readonly products = signal<Product[]>([]);
  protected readonly beneficiaries = signal<Beneficiary[]>([]);
  protected readonly movements = signal<Movement[]>([]);
  protected readonly availablePercent = computed(() =>
    this.totalProducts() ? (this.availableProducts() / this.totalProducts()) * 100 : 0,
  );
  protected readonly searchResults = computed(() => {
    const term = this.searchTerm().trim().toLocaleLowerCase('it');
    if (!term) return [];

    const filter = this.activeFilter();
    const productResults: SearchResult[] = filter === 'Codice beneficiario' ? [] : this.products()
      .filter((product) => product.name.toLocaleLowerCase('it').includes(term))
      .map((product) => ({ id: `product-${product.id}`, kind: 'Prodotto', label: product.name, detail: 'Prodotto' }));
    const beneficiaryResults: SearchResult[] = filter === 'Prodotti' ? [] : this.beneficiaries()
      .filter((beneficiary) => beneficiary.code.toLocaleLowerCase('it').includes(term))
      .map((beneficiary) => ({ id: `beneficiary-${beneficiary.id}`, kind: 'Beneficiario', label: beneficiary.code, detail: 'Codice beneficiario' }));

    return [...productResults, ...beneficiaryResults].slice(0, 8);
  });

  constructor() {
    this.loadDashboard();
  }

  private loadDashboard(): void {
    this.api.get<DashboardResponse>('dashboard').subscribe({
      next: ({ data: { products, beneficiaries, distributions, inbounds } }) => {
      this.products.set(products);
      this.beneficiaries.set(beneficiaries);
      this.totalProducts.set(products.length);
      this.availableProducts.set(products.filter((product) =>
        this.relatedMany(product.storages).reduce((quantity, storage) => quantity + (storage.quantity || 0), 0) > 0,
      ).length);
      this.beneficiaryCount.set(beneficiaries.length);

      const movements: Movement[] = [
        ...inbounds.map((inbound) => this.toInboundMovement(inbound)),
        ...distributions.flatMap((distribution) => this.toDistributionMovements(distribution)),
      ].sort((left, right) => right.sortValue - left.sortValue).slice(0, 6);
      this.movements.set(movements);
      this.loading.set(false);
      },
      error: () => {
        this.hasLoadError.set(true);
        this.loading.set(false);
      },
    });
  }

  private relatedOne<T>(relation: Relation<T>): T | undefined {
    if (!relation) return undefined;
    if (typeof relation === 'object' && 'data' in relation) {
      const data = relation.data;
      return Array.isArray(data) ? data[0] : data ?? undefined;
    }
    return relation as T;
  }

  private relatedMany<T>(relation: RelationList<T>): T[] {
    if (!relation) return [];
    if (typeof relation === 'object' && 'data' in relation) {
      return relation.data ?? [];
    }
    return relation;
  }

  private toInboundMovement(inbound: Inbound): Movement {
    const product = this.relatedOne(inbound.product);
    const operator = this.relatedOne(inbound.operator);
    const timestamp = this.activityTimestamp(inbound.received_at, inbound.createdAt);
    return {
      id: `inbound-${inbound.documentId ?? inbound.id}`,
      date: this.formatDate(timestamp),
      time: this.formatTime(timestamp),
      sortValue: this.timestamp(timestamp),
      tone: 'green',
      type: 'Carico',
      product: product?.name ?? 'Prodotto non disponibile',
      quantity: inbound.quantity,
      person: '-',
      operator: this.operatorName(operator),
    };
  }

  private toDistributionMovements(distribution: Distribution): Movement[] {
    const beneficiary = this.relatedOne(distribution.beneficiary);
    const operator = this.relatedOne(distribution.operator);
    const timestamp = this.activityTimestamp(distribution.delivery_date, distribution.createdAt);
    return this.relatedMany(distribution.distribution_items).map((item) => ({
      id: `distribution-${distribution.documentId ?? distribution.id}-${item.documentId ?? item.id}`,
      date: this.formatDate(timestamp),
      time: this.formatTime(timestamp),
      sortValue: this.timestamp(timestamp),
      tone: 'blue',
      type: 'Distribuzione',
      product: this.relatedOne(item.product)?.name ?? 'Prodotto non disponibile',
      quantity: item.quantity,
      person: beneficiary?.code ?? '-',
      operator: this.operatorName(operator),
    }));
  }

  private operatorName(operator?: Operator): string {
    return [operator?.name, operator?.surname].filter(Boolean).join(' ') || operator?.username || '-';
  }

  private timestamp(value: string): number {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  private activityTimestamp(date: string | undefined, createdAt: string | undefined): string {
    if (!date) return createdAt ?? '';
    const creationTime = createdAt?.match(/T(.+)$/)?.[1];
    return creationTime ? `${date}T${creationTime}` : date;
  }

  private formatDate(value: string): string {
    const date = this.parseDate(value);
    return date ? new Intl.DateTimeFormat('it-IT').format(date) : '-';
  }

  private formatTime(value: string): string {
    const date = this.parseDate(value);
    return date && value.includes('T')
      ? new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' }).format(date)
      : '-';
  }

  private parseDate(value: string): Date | undefined {
    if (!value) return undefined;
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
}
