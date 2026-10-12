import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '@core/services/api';
import { Auth } from '@core/services/auth';

type Relation<T> = T | { data: T | null } | null | undefined;
type RelationList<T> = T[] | { data: T[] | null } | null | undefined;

interface Place {
  documentId: string;
  name: string;
}

interface Category {
  documentId: string;
  name: string;
}

interface Storage {
  documentId: string;
  quantity: number;
  place?: Relation<Place>;
}

interface Product {
  documentId: string;
  name: string;
  unit: number;
  reservationStock: number;
  category?: Relation<Category>;
  storages?: RelationList<Storage>;
}

interface WarehouseResponse {
  data: {
    products: Product[];
    categories: Category[];
  };
}

interface WarehouseRow {
  id: string;
  productId: string;
  name: string;
  category: string;
  location: string;
  quantity: number;
  bookable: boolean;
  status: 'available' | 'empty';
}

@Component({
  imports: [RouterLink],
  selector: 'app-warehouse',
  styleUrl: './warehouse.scss',
  templateUrl: './warehouse.html',
})
export class Warehouse {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly productDialog = viewChild<ElementRef<HTMLDialogElement>>('productDialog');

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly query = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly locationFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly view = signal<'list' | 'grid'>('list');
  protected readonly newName = signal('');
  protected readonly newUnit = signal(1);
  protected readonly newCategory = signal('');
  protected readonly canReserve = computed(() => this.auth.operator()?.role?.replace(/,+$/, '').trim() === 'admin-negozio');
  protected readonly totalUnits = computed(() => this.rows().reduce((sum, row) => sum + row.quantity, 0));
  protected readonly rows = computed(() => this.products().flatMap((product) => {
    const storages = this.relatedMany(product.storages);
    const category = this.relatedOne(product.category)?.name ?? 'Senza categoria';
    const records = storages.length ? storages : [null];

    return records.map((storage) => {
      const quantity = storage?.quantity ?? 0;
      return {
        id: `${product.documentId}-${storage?.documentId ?? 'unassigned'}`,
        productId: product.documentId,
        name: product.name,
        category,
        location: this.relatedOne(storage?.place)?.name ?? 'Non assegnato',
        quantity,
        bookable: product.reservationStock > 0,
        status: quantity > 0 ? 'available' as const : 'empty' as const,
      };
    });
  }));
  protected readonly filteredRows = computed(() => {
    const term = this.query().trim().toLocaleLowerCase('it');
    return this.rows().filter((row) =>
      (!term || `${row.productId} ${row.name} ${row.category} ${row.location}`.toLocaleLowerCase('it').includes(term)) &&
      (!this.categoryFilter() || row.category === this.categoryFilter()) &&
      (!this.locationFilter() || row.location === this.locationFilter()) &&
      (!this.statusFilter() || row.status === this.statusFilter()),
    );
  });
  protected readonly locations = computed(() => [...new Set(this.rows().map((row) => row.location))].sort((a, b) => a.localeCompare(b, 'it')));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.get<WarehouseResponse>('warehouse').subscribe({
      next: ({ data }) => {
        this.products.set(data.products ?? []);
        this.categories.set(data.categories ?? []);
        this.loading.set(false);
        this.error.set('');
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Impossibile caricare il magazzino. Accedi di nuovo e verifica che Strapi sia avviato.');
      },
    });
  }

  protected exportCsv(): void {
    const rows = [
      ['ID prodotto', 'Prodotto', 'Categoria', 'Ubicazione', 'Quantità', 'Stato'],
      ...this.filteredRows().map((row) => [row.productId, row.name, row.category, row.location, row.quantity, this.statusLabel(row.status)]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'magazzino.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected openProductDialog(): void {
    this.error.set('');
    this.newName.set('');
    this.newUnit.set(1);
    this.newCategory.set(this.categories()[0]?.documentId ?? '');
    this.productDialog()?.nativeElement.showModal();
  }

  protected closeProductDialog(): void {
    this.productDialog()?.nativeElement.close();
  }

  protected createProduct(event: SubmitEvent): void {
    event.preventDefault();
    const name = this.newName().trim();
    const unit = this.newUnit();
    const category = this.newCategory();
    if (!name || !Number.isInteger(unit) || unit < 1 || !category) {
      this.error.set('Inserisci nome, unità e categoria validi.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api.post('warehouse/products', { name, unit, category }).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeProductDialog();
        this.load();
      },
      error: (response) => {
        this.saving.set(false);
        this.error.set(response.error?.error?.message ?? 'Non è stato possibile creare il prodotto.');
      },
    });
  }

  protected statusLabel(status: WarehouseRow['status']): string {
    return status === 'available' ? 'Disponibile' : 'Esaurito';
  }

  protected reserveProduct(productId: string): void {
    this.router.navigate(['/ordinazioni'], { queryParams: { product: productId } });
  }

  private relatedOne<T>(relation: Relation<T>): T | undefined {
    if (!relation) return undefined;
    if (typeof relation === 'object' && 'data' in relation) return relation.data ?? undefined;
    return relation as T;
  }

  private relatedMany<T>(relation: RelationList<T>): T[] {
    if (!relation) return [];
    if (typeof relation === 'object' && 'data' in relation) return relation.data ?? [];
    return relation;
  }
}
