import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '@core/services/api';
import { can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';
import { CountUp } from '@shared/directives/count-up';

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
  unit_value: number | null;
  reservationStock: number;
  category?: Relation<Category>;
  storages?: RelationList<Storage>;
}

interface WarehouseResponse {
  data: {
    products: Product[];
    categories: Category[];
    places: Place[];
  };
}

interface WarehouseRow {
  id: string;
  productId: string;
  name: string;
  unit: number;
  originalPrice: number | null;
  category: string;
  categoryId: string;
  location: string;
  placeId: string;
  storageId: string | null;
  quantity: number;
  bookable: boolean;
  status: 'available' | 'empty';
}

@Component({
  imports: [CountUp, RouterLink],
  selector: 'app-warehouse',
  styleUrl: './warehouse.scss',
  templateUrl: './warehouse.html',
})
export class Warehouse {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly productDialog = viewChild<ElementRef<HTMLDialogElement>>('productDialog');
  private readonly stockDialog = viewChild<ElementRef<HTMLDialogElement>>('stockDialog');

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly places = signal<Place[]>([]);
  protected readonly query = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly locationFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly view = signal<'list' | 'grid'>('list');
  protected readonly newName = signal('');
  protected readonly newUnit = signal(1);
  protected readonly newOriginalPrice = signal<number | null>(0);
  protected readonly newCategory = signal('');
  protected readonly newQuantity = signal(0);
  protected readonly newPlace = signal('');
  protected readonly editingRow = signal<WarehouseRow | null>(null);
  protected readonly stockRow = signal<WarehouseRow | null>(null);
  protected readonly stockQuantity = signal(1);
  protected readonly stockPlace = signal('');
  protected readonly canManageInventory = computed(() => can(this.auth.operator(), 'manageWarehouse'));
  protected readonly canRequest = computed(() => can(this.auth.operator(), 'createRequests'));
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
        unit: product.unit,
        originalPrice: product.unit_value,
        category,
        categoryId: this.relatedOne(product.category)?.documentId ?? '',
        location: this.relatedOne(storage?.place)?.name ?? 'Non assegnato',
        placeId: this.relatedOne(storage?.place)?.documentId ?? '',
        storageId: storage?.documentId ?? null,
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
        this.places.set(data.places ?? []);
        if (!this.newPlace()) {
          this.newPlace.set(this.places().find((place) => place.documentId === this.auth.operator()?.place?.documentId)?.documentId ?? this.places()[0]?.documentId ?? '');
        }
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
    this.actionError.set('');
    this.editingRow.set(null);
    this.newName.set('');
    this.newUnit.set(1);
    this.newOriginalPrice.set(0);
    this.newCategory.set(this.categories()[0]?.documentId ?? '');
    this.newQuantity.set(0);
    this.newPlace.set(this.auth.operator()?.place?.documentId ?? this.places()[0]?.documentId ?? '');
    this.productDialog()?.nativeElement.showModal();
  }

  protected openEditDialog(row: WarehouseRow): void {
    this.actionError.set('');
    this.editingRow.set(row);
    this.newName.set(row.name);
    this.newUnit.set(row.unit);
    this.newOriginalPrice.set(row.originalPrice ?? 0);
    this.newCategory.set(row.categoryId);
    this.newQuantity.set(row.quantity);
    this.newPlace.set(row.placeId || this.places()[0]?.documentId || '');
    this.productDialog()?.nativeElement.showModal();
  }

  protected closeProductDialog(): void {
    this.actionError.set('');
    this.productDialog()?.nativeElement.close();
  }

  protected openStockDialog(row: WarehouseRow): void {
    this.actionError.set('');
    this.stockRow.set(row);
    this.stockQuantity.set(1);
    this.stockPlace.set(row.placeId || this.auth.operator()?.place?.documentId || this.places()[0]?.documentId || '');
    this.stockDialog()?.nativeElement.showModal();
  }

  protected closeStockDialog(): void {
    this.actionError.set('');
    this.stockDialog()?.nativeElement.close();
  }

  protected addStock(event: SubmitEvent): void {
    event.preventDefault();
    const row = this.stockRow();
    const quantity = this.stockQuantity();
    const place = this.stockPlace();
    if (!row || !Number.isInteger(quantity) || quantity < 1 || !place) {
      this.actionError.set('Inserisci una quantità maggiore di zero e seleziona un magazzino.');
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    this.api.post(`warehouse/products/${row.productId}/stock`, { quantity, place }).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeStockDialog();
        this.load();
      },
      error: (response) => {
        this.saving.set(false);
        this.actionError.set(response.error?.error?.message ?? 'Non è stato possibile aggiungere la giacenza.');
      },
    });
  }

  protected saveProduct(event: SubmitEvent): void {
    event.preventDefault();
    const name = this.newName().trim();
    const submittedUnit = new FormData(event.currentTarget as HTMLFormElement).get('unit');
    const unit = Number(submittedUnit);
    const originalPrice = this.newOriginalPrice();
    const category = this.newCategory();
    const quantity = unit;
    const place = this.newPlace();
    if (!name || !Number.isInteger(unit) || unit < 1 || originalPrice === null || !Number.isFinite(originalPrice) || originalPrice < 0 || !category || !Number.isInteger(quantity) || quantity < 0 || (quantity > 0 && !place)) {
      this.actionError.set('Inserisci nome, unità, prezzo, categoria e quantità validi. Se la quantità è maggiore di zero, seleziona anche il magazzino.');
      return;
    }

    this.saving.set(true);
    this.actionError.set('');
    const row = this.editingRow();
    const payload = { name, unit, unit_value: originalPrice, category, quantity, place, storage: row?.storageId ?? undefined };
    const request = row
      ? this.api.put<{ data: { documentId: string; unit: number; unit_value: number | null } }>(`warehouse/products/${row.productId}`, payload)
      : this.api.post<{ data: { documentId: string; unit: number; unit_value: number | null } }>('warehouse/products', payload);
    request.subscribe({
      next: (response) => {
        if (row && response.data.unit !== unit) {
          this.saving.set(false);
          this.actionError.set(`L'unità non è stata aggiornata: il database ha restituito ${response.data.unit}.`);
          return;
        }
        if (response.data.unit_value == null || Number(response.data.unit_value) !== originalPrice) {
          this.saving.set(false);
          this.actionError.set(`Il prezzo originale non è stato aggiornato: il database ha restituito ${response.data.unit_value}.`);
          return;
        }
        this.saving.set(false);
        this.closeProductDialog();
        this.load();
      },
      error: (response) => {
        this.saving.set(false);
        this.actionError.set(response.error?.error?.message ?? 'Non è stato possibile salvare il prodotto.');
      },
    });
  }

  protected deleteProduct(row: WarehouseRow): void {
    this.actionError.set('');
    if (!window.confirm(`Eliminare "${row.name}"? L’operazione non si può annullare.`)) return;

    this.api.delete(`warehouse/products/${row.productId}`).subscribe({
      next: () => {
        this.closeProductDialog();
        this.load();
      },
      error: (response) => {
        this.actionError.set(response.error?.error?.message ?? 'Non è stato possibile eliminare il prodotto.');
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
