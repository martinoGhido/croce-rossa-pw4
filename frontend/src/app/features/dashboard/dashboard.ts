import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '@core/services/api';
import { CountUp } from '@shared/directives/count-up';

type RequestStatus = 'pending' | 'approved' | 'preparing' | 'delivered' | 'rejected';

interface PlaceSummary {
  documentId: string;
  name: string;
  address: string;
  /** Il magazzino centrale, che non è un negozio. */
  metro: boolean;
  windowDays: number;
  admins: string[];
  staff: number;
  /** Ritiri e persone servite negli ultimi 30 giorni. */
  pickups: number;
  people: number;
}

interface Overview {
  totals: {
    shops: number;
    staff: number;
    beneficiaries: number;
    pendingBeneficiaries: number;
    pickupsThisMonth: number;
    alertsThisMonth: number;
    openRequests: number;
  };
  pickupsByDay: { date: string; count: number }[];
  requests: Record<RequestStatus, number>;
  places: PlaceSummary[];
}

const REQUEST_STATUS: { key: RequestStatus; label: string; tone: string }[] = [
  { key: 'pending', label: 'In attesa', tone: 'amber' },
  { key: 'approved', label: 'Approvate', tone: 'green' },
  { key: 'preparing', label: 'In preparazione', tone: 'blue' },
  { key: 'delivered', label: 'Consegnate', tone: 'slate' },
  { key: 'rejected', label: 'Rifiutate', tone: 'red' },
];

const EMPTY: Overview = {
  totals: {
    shops: 0,
    staff: 0,
    beneficiaries: 0,
    pendingBeneficiaries: 0,
    pickupsThisMonth: 0,
    alertsThisMonth: 0,
    openRequests: 0,
  },
  pickupsByDay: [],
  requests: { pending: 0, approved: 0, preparing: 0, delivered: 0, rejected: 0 },
  places: [],
};

/** Pagina del super admin: andamento generale e apertura di nuovi negozi. */
@Component({
  imports: [CountUp, ReactiveFormsModule],
  selector: 'app-dashboard',
  styleUrl: './dashboard.scss',
  templateUrl: './dashboard.html',
})
export class Dashboard {
  private readonly api = inject(Api);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly statuses = REQUEST_STATUS;

  protected readonly overview = signal<Overview>(EMPTY);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly totals = computed(() => this.overview().totals);

  /** Barre dei ritiri giornalieri: altezza in percentuale del giorno più pieno. */
  protected readonly days = computed(() => {
    const days = this.overview().pickupsByDay;
    const max = Math.max(1, ...days.map((day) => day.count));
    return days.map((day) => {
      const date = new Date(day.date);
      return {
        ...day,
        height: (day.count / max) * 100,
        day: date.getDate(),
        // Il mese compare solo sul primo giorno e a ogni cambio di mese.
        month: date.getDate() === 1 || day === days[0] ? date.toLocaleDateString('it-IT', { month: 'short' }) : '',
        label: date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }),
      };
    });
  });
  protected readonly peakDay = computed(() =>
    Math.max(0, ...this.overview().pickupsByDay.map((day) => day.count)),
  );
  protected readonly pickupsInTrend = computed(() =>
    this.overview().pickupsByDay.reduce((sum, day) => sum + day.count, 0),
  );

  protected readonly requestTotal = computed(() =>
    Object.values(this.overview().requests).reduce((sum, count) => sum + count, 0),
  );
  /** Sedi ordinate per ritiri, con la lunghezza della barra rispetto alla più attiva. */
  protected readonly places = computed(() => {
    const places = this.overview().places;
    const max = Math.max(1, ...places.map((place) => place.pickups));
    return [...places]
      .sort((a, b) => b.pickups - a.pickups || a.name.localeCompare(b.name, 'it'))
      .map((place) => ({ ...place, share: (place.pickups / max) * 100 }));
  });

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    address: [''],
    windowDays: [30, [Validators.required, Validators.min(1), Validators.max(365)]],
    admin: this.fb.group({
      name: ['', Validators.required],
      surname: ['', Validators.required],
      username: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(4)]],
    }),
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.get<Overview>('management/overview').subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.loading.set(false);
        this.error.set('');
      },
      error: (response: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.message(response));
      },
    });
  }

  protected share(count: number): number {
    return this.requestTotal() ? (count / this.requestTotal()) * 100 : 0;
  }

  protected open(): void {
    this.form.reset();
    this.formError.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    this.api.post('management/shops', this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.close();
        this.load();
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.formError.set(this.message(response));
      },
    });
  }

  private message(response: HttpErrorResponse): string {
    return (
      response.error?.error?.message ??
      (response.status === 0
        ? 'Impossibile contattare il server, riprova più tardi'
        : 'Si è verificato un errore, riprova')
    );
  }
}
