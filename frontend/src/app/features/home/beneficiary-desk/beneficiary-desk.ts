import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '@core/services/api';
import {
  DeskBeneficiary,
  StockRow,
  Suggestion,
  ageOf,
  daysAgo,
  formatDate,
  piecesOf,
} from '../desk';

const SEARCH_DELAY_MS = 250;

/** Sportello: cerca il beneficiario che si presenta, ne mostra la situazione e registra il ritiro. */
@Component({
  imports: [RouterLink],
  selector: 'app-beneficiary-desk',
  styleUrl: './beneficiary-desk.scss',
  templateUrl: './beneficiary-desk.html',
})
export class BeneficiaryDesk implements OnInit {
  private readonly api = inject(Api);

  /** Giacenze del negozio da cui si può consegnare. */
  readonly stock = input.required<StockRow[]>();
  /** Codice da aprire direttamente quando lo sportello è usato dalla scheda beneficiario. */
  readonly initialCode = input('');
  /** `false` per chi non ha una sede: può solo consultare. */
  readonly canServe = input.required<boolean>();
  /** Nome della sede, mostrato come luogo del ritiro. */
  readonly shopName = input('');
  /** Emesso dopo ogni ritiro registrato, per aggiornare il resto della pagina. */
  readonly registered = output<void>();

  protected readonly formatDate = formatDate;
  protected readonly daysAgo = daysAgo;
  protected readonly piecesOf = piecesOf;
  protected readonly today = formatDate(new Date().toISOString());

  protected readonly query = signal('');
  protected readonly searching = signal(false);
  protected readonly results = signal<DeskBeneficiary[]>([]);
  protected readonly selected = signal<DeskBeneficiary | null>(null);

  /** Prodotti consigliati per il beneficiario aperto. */
  protected readonly suggestions = signal<Suggestion[]>([]);
  /** Pezzi scelti per prodotto nel ritiro in corso. */
  protected readonly quantities = signal<Record<string, number>>({});
  protected readonly productFilter = signal('');
  protected readonly report = signal(false);
  protected readonly motivation = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchCount = 0;

  ngOnInit(): void {
    const code = this.initialCode().trim();
    if (code) this.search(code);
  }

  protected readonly age = computed(() => ageOf(this.selected()?.birthDate ?? null));
  protected readonly lastPickup = computed(() => this.selected()?.history[0] ?? null);
  protected readonly olderPickups = computed(() => this.selected()?.history.slice(1) ?? []);

  /** Prodotti censiti nella giacenza della sede, inclusi quelli momentaneamente esauriti. */
  protected readonly products = computed(() => {
    const filter = this.productFilter().trim().toLowerCase();
    return this.stock().filter(
      (row) => !filter || `${row.name} ${row.category}`.toLowerCase().includes(filter),
    );
  });
  /** Consigli ancora da applicare: spariscono quando la quantità scelta li raggiunge. */
  protected readonly openSuggestions = computed(() =>
    this.suggestions().filter(
      (suggestion) => (this.quantities()[suggestion.product] ?? 0) < suggestion.quantity,
    ),
  );
  protected readonly hasProducts = computed(() => this.stock().length > 0);
  protected readonly lines = computed(() =>
    Object.entries(this.quantities())
      .filter(([, quantity]) => quantity > 0)
      .map(([product, quantity]) => ({ product, quantity })),
  );
  protected readonly pieces = computed(() =>
    this.lines().reduce((sum, line) => sum + line.quantity, 0),
  );

  protected search(query: string): void {
    this.query.set(query);
    this.notice.set('');
    clearTimeout(this.searchTimer);
    if (!query.trim()) {
      this.results.set([]);
      this.searching.set(false);
      return;
    }

    this.searching.set(true);
    // Si aspetta una pausa nella digitazione e si scartano le risposte superate da una ricerca più recente.
    this.searchTimer = setTimeout(() => {
      const count = ++this.searchCount;
      this.api
        .get<{ beneficiaries: DeskBeneficiary[] }>('desk/beneficiaries', {
          query: query.trim(),
        })
        .subscribe({
          next: ({ beneficiaries }) => {
            if (count !== this.searchCount) return;
            this.results.set(beneficiaries);
            this.searching.set(false);
            const initialCode = this.initialCode().trim().toUpperCase();
            const initial = beneficiaries.find((person) => person.code.toUpperCase() === initialCode);
            if (initial) this.select(initial);
          },
          error: (response: HttpErrorResponse) => {
            if (count !== this.searchCount) return;
            this.searching.set(false);
            this.error.set(this.message(response));
          },
        });
    }, SEARCH_DELAY_MS);
  }

  /** Con Invio si apre direttamente il primo risultato. */
  protected openFirst(): void {
    const first = this.results()[0];
    if (first) this.select(first);
  }

  protected select(beneficiary: DeskBeneficiary): void {
    this.selected.set(beneficiary);
    this.resetPickup();
    this.error.set('');
    this.notice.set('');
    this.loadSuggestions(beneficiary);
  }

  /** Porta la quantità del prodotto a quella consigliata. */
  protected apply(suggestion: Suggestion): void {
    const row = this.stock().find((item) => item.documentId === suggestion.product);
    if (row) this.setQuantity(row, suggestion.quantity);
  }

  protected applyAll(): void {
    for (const suggestion of this.openSuggestions()) this.apply(suggestion);
  }

  protected clear(): void {
    this.selected.set(null);
    this.suggestions.set([]);
    this.query.set('');
    this.results.set([]);
    this.resetPickup();
    this.error.set('');
  }

  protected setQuantity(row: StockRow, quantity: number): void {
    const clamped = Math.max(0, Math.min(row.quantity, Math.trunc(quantity) || 0));
    this.quantities.update((quantities) => ({ ...quantities, [row.documentId]: clamped }));
  }

  /** Quantità scritta a mano: il campo torna al valore ammesso se quello digitato non lo è. */
  protected typeQuantity(row: StockRow, field: HTMLInputElement): void {
    this.setQuantity(row, field.valueAsNumber);
    field.value = String(this.quantities()[row.documentId]);
  }

  protected submit(beneficiary: DeskBeneficiary): void {
    if (!this.lines().length || this.saving()) return;
    if (this.report() && !this.motivation().trim()) {
      this.error.set('Scrivi il motivo della segnalazione');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .post<{ alerted: boolean; beneficiary: DeskBeneficiary }>(
        'desk/pickups',
        {
          beneficiary: beneficiary.documentId,
          items: this.lines(),
          report: this.report(),
          motivation: this.motivation(),
        },
      )
      .subscribe({
        next: ({ alerted, beneficiary: updated }) => {
          this.saving.set(false);
          this.selected.set(updated);
          this.resetPickup();
          this.loadSuggestions(updated);
          this.notice.set(
            alerted
              ? `Ritiro registrato e segnalato. Motivo: ${updated.history[0]?.alert ?? 'non indicato'}`
              : 'Ritiro registrato correttamente.',
          );
          this.registered.emit();
        },
        error: (response: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(this.message(response));
        },
      });
  }

  private loadSuggestions(beneficiary: DeskBeneficiary): void {
    this.suggestions.set([]);
    if (!beneficiary.verified || !this.canServe()) return;

    const path = `desk/beneficiaries/${beneficiary.documentId}/suggestions`;
    this.api.get<{ suggestions: Suggestion[] }>(path).subscribe({
      // I consigli sono un aiuto: se non arrivano si lavora comunque dall'elenco dei prodotti.
      next: ({ suggestions }) => {
        if (this.selected()?.documentId === beneficiary.documentId)
          this.suggestions.set(suggestions);
      },
      error: () => this.suggestions.set([]),
    });
  }

  private resetPickup(): void {
    this.quantities.set({});
    this.productFilter.set('');
    this.report.set(false);
    this.motivation.set('');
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
