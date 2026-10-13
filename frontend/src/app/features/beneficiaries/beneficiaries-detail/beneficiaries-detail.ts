import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { can } from '@core/models/permissions';
import { Api } from '@core/services/api';
import { Auth } from '@core/services/auth';
import { Beneficiary } from '@features/beneficiaries/beneficiary';
import { BeneficiaryDesk } from '@features/home/beneficiary-desk/beneficiary-desk';
import { DeskOverview } from '@features/home/desk';

const EMPTY: DeskOverview = {
  shop: null,
  today: { pickups: 0, people: 0 },
  arrivals: [],
  stock: [],
  recent: [],
};

@Component({
  imports: [BeneficiaryDesk, RouterLink],
  selector: 'app-beneficiaries-detail',
  styleUrl: './beneficiaries-detail.scss',
  templateUrl: './beneficiaries-detail.html',
})
export class BeneficiariesDetail {
  private readonly api = inject(Api);
  private readonly operator = inject(Auth).operator;
  private readonly documentId = inject(ActivatedRoute).snapshot.paramMap.get('documentId') ?? '';

  protected readonly overview = signal<DeskOverview>(EMPTY);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly code = signal('');
  protected readonly canRegisterPickups = computed(() => can(this.operator(), 'registerPickups'));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.get<{ beneficiaries: Beneficiary[] }>('beneficiary-registry').subscribe({
      next: ({ beneficiaries }) => {
        const beneficiary = beneficiaries.find((row) => row.documentId === this.documentId);
        if (!beneficiary) {
          this.loading.set(false);
          this.error.set('Beneficiario non trovato nell’elenco');
          return;
        }

        this.code.set(beneficiary.code);
        this.loadOverview();
      },
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  protected refreshStock(): void {
    this.loadOverview();
  }

  private loadOverview(): void {
    this.api.get<DeskOverview>('desk').subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      },
      error: (response: HttpErrorResponse) => this.fail(response),
    });
  }

  private fail(response: HttpErrorResponse): void {
    this.loading.set(false);
    this.error.set(
      response.error?.error?.message ??
        (response.status === 0
          ? 'Impossibile contattare il server, riprova più tardi'
          : 'Si è verificato un errore, riprova'),
    );
  }
}