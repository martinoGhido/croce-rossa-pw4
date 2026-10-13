import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '@core/services/api';
import { can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';
import { CountUp } from '@shared/directives/count-up';
import {
  BENEFICIARY_STATUS,
  Beneficiary,
  BeneficiaryPlace,
  BeneficiaryStatus,
  ageOf,
  familyOf,
  formatDate,
  formatDateTime,
} from './beneficiary';
import { BeneficiaryForm } from './beneficiary-form/beneficiary-form';

const PAGE_SIZE = 8;
const PENDING_PREVIEW = 3;
const CHART_MONTHS = 6;
const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

const monthKey = (date: Date): string => `${date.getFullYear()}-${date.getMonth()}`;

@Component({
  imports: [BeneficiaryForm, CountUp, RouterLink],
  selector: 'app-beneficiaries',
  styleUrl: './beneficiaries.scss',
  templateUrl: './beneficiaries.html',
})
export class Beneficiaries {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly statuses = BENEFICIARY_STATUS;
  protected readonly statusOptions = Object.entries(BENEFICIARY_STATUS) as [
    BeneficiaryStatus,
    { label: string },
  ][];
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly familyOf = familyOf;
  protected readonly ageOf = ageOf;

  protected readonly beneficiaries = signal<Beneficiary[]>([]);
  protected readonly places = signal<BeneficiaryPlace[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly query = signal('');
  protected readonly statusFilter = signal<BeneficiaryStatus | ''>('');
  protected readonly view = signal<'list' | 'cards'>('list');
  protected readonly page = signal(1);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Beneficiary | null>(null);

  protected readonly canVerify = computed(() => can(this.auth.operator(), 'verifyBeneficiaries'));
  /** Gli operatori semplici consultano i beneficiari ma non li iscrivono. */
  protected readonly canRegister = computed(() => can(this.auth.operator(), 'registerBeneficiaries'));
  protected readonly canManageBeneficiaries = computed(() =>
    can(this.auth.operator(), 'manageBeneficiaries'),
  );
  protected readonly defaultPlaceId = computed(() => this.auth.operator()?.place?.documentId ?? '');

  protected readonly filtered = computed(() => {
    const query = this.query().trim().toLowerCase();
    const status = this.statusFilter();
    return this.beneficiaries().filter(
      (beneficiary) =>
        (!status || beneficiary.status === status) &&
        (!query || beneficiary.code.toLowerCase().includes(query)),
    );
  });

  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)),
  );
  // Dopo un filtro la pagina corrente può non esistere più.
  protected readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  protected readonly pageRows = computed(() => {
    const start = (this.currentPage() - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  protected readonly range = computed(() => {
    const first = (this.currentPage() - 1) * PAGE_SIZE + 1;
    return `${first}–${first + this.pageRows().length - 1}`;
  });
  /** Pagine da mostrare: prima, ultima e quelle attorno alla corrente; `null` è un salto. */
  protected readonly pages = computed(() => {
    const current = this.currentPage();
    const shown = Array.from({ length: this.pageCount() }, (_, index) => index + 1).filter(
      (page) => page === 1 || page === this.pageCount() || Math.abs(page - current) <= 1,
    );
    return shown.flatMap((page, index) =>
      index && page - shown[index - 1] > 1 ? [null, page] : [page],
    );
  });
  protected readonly allOnPageSelected = computed(
    () =>
      this.pageRows().length > 0 &&
      this.pageRows().every((row) => this.selected().has(row.documentId)),
  );

  protected readonly active = computed(() => this.withStatus('active').length);
  protected readonly activeShare = computed(() => {
    const total = this.beneficiaries().length;
    return total ? ((this.active() / total) * 100).toFixed(1).replace('.', ',') : '0';
  });
  /** Iscrizioni in attesa, dalla più recente. */
  protected readonly pending = computed(() =>
    this.withStatus('pending').sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)),
  );
  protected readonly pendingPreview = computed(() => this.pending().slice(0, PENDING_PREVIEW));

  /** Nuove iscrizioni negli ultimi mesi, dal più vecchio a quello corrente. */
  protected readonly months = computed(() => {
    const counts = new Map<string, number>();
    for (const beneficiary of this.beneficiaries()) {
      const key = monthKey(new Date(beneficiary.registeredAt));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const now = new Date();
    const months = Array.from({ length: CHART_MONTHS }, (_, index) => {
      const month = new Date(now.getFullYear(), now.getMonth() - (CHART_MONTHS - 1 - index), 1);
      return {
        label: MONTHS[month.getMonth()],
        count: counts.get(monthKey(month)) ?? 0,
        current: index === CHART_MONTHS - 1,
      };
    });
    const max = Math.max(1, ...months.map((month) => month.count));
    return months.map((month) => ({ ...month, height: (month.count / max) * 100 }));
  });
  protected readonly newThisMonth = computed(() => this.months().at(-1)?.count ?? 0);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.get<{ beneficiaries: Beneficiary[]; places: BeneficiaryPlace[] }>('beneficiary-registry').subscribe({
      next: ({ beneficiaries, places }) => {
        this.beneficiaries.set(beneficiaries);
        this.places.set(places ?? []);
        this.loading.set(false);
        this.saving.set(false);
        this.error.set('');
      },
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    this.page.set(1);
  }

  protected setStatusFilter(status: string): void {
    this.statusFilter.set(status as BeneficiaryStatus | '');
    this.page.set(1);
  }

  protected toggle(beneficiary: Beneficiary): void {
    const selected = new Set(this.selected());
    if (!selected.delete(beneficiary.documentId)) {
      selected.add(beneficiary.documentId);
    }
    this.selected.set(selected);
  }

  protected openBeneficiary(beneficiary: Beneficiary): void {
    this.router.navigate(['/beneficiari', beneficiary.documentId]);
  }

  protected toggleAllOnPage(): void {
    const selected = new Set(this.selected());
    const select = !this.allOnPageSelected();
    for (const row of this.pageRows()) {
      if (select) {
        selected.add(row.documentId);
      } else {
        selected.delete(row.documentId);
      }
    }
    this.selected.set(selected);
  }

  protected verify(beneficiary: Beneficiary): void {
    this.saving.set(true);
    this.api.put(`beneficiary-registry/${beneficiary.documentId}/verify`, {}).subscribe({
      next: () => this.load(),
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  protected openForm(beneficiary: Beneficiary | null = null): void {
    this.editing.set(beneficiary);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
  }

  protected deleteBeneficiary(beneficiary: Beneficiary): void {
    if (!window.confirm(`Eliminare il beneficiario ${beneficiary.code}? L'operazione non si può annullare.`)) {
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api.delete(`beneficiary-registry/${beneficiary.documentId}`).subscribe({
      next: () => {
        this.selected.update((selected) => {
          const next = new Set(selected);
          next.delete(beneficiary.documentId);
          return next;
        });
        this.load();
      },
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  /** Scarica in un CSV apribile con Excel i beneficiari selezionati o, se non ce ne sono, quelli filtrati. */
  protected export(): void {
    const selected = this.selected();
    const chosen = this.beneficiaries().filter((row) => selected.has(row.documentId));
    const rows = [
      ['Codice', 'Sede affiliata', 'Nucleo', 'Minori', 'Data di nascita', 'Ultimo ritiro', 'Ritiri', 'Stato'],
      ...(chosen.length ? chosen : this.filtered()).map((row) => [
        row.code,
        row.shop ?? '',
        row.familySize ?? '',
        row.childrenCount ?? '',
        row.birthDate ? formatDate(row.birthDate) : '',
        row.lastDelivery ? formatDate(row.lastDelivery) : '',
        row.deliveries,
        BENEFICIARY_STATUS[row.status].label,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';'))
      .join('\r\n');

    const link = document.createElement('a');
    // Il BOM serve a Excel per riconoscere l'UTF-8.
    link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'beneficiari.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  private withStatus(status: BeneficiaryStatus): Beneficiary[] {
    return this.beneficiaries().filter((beneficiary) => beneficiary.status === status);
  }

  private fail(response: HttpErrorResponse): void {
    this.loading.set(false);
    this.saving.set(false);
    this.error.set(
      response.error?.error?.message ??
        (response.status === 0
          ? 'Impossibile contattare il server, riprova più tardi'
          : 'Si è verificato un errore, riprova'),
    );
  }
}
