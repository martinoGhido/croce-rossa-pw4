import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '@core/services/api';
import { Beneficiary, BeneficiaryPlace } from '../beneficiary';

/** Finestra per registrare un'iscrizione, che resta in attesa di verifica. */
@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-beneficiary-form',
  styleUrl: './beneficiary-form.scss',
  templateUrl: './beneficiary-form.html',
})
export class BeneficiaryForm implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(Api);

  readonly beneficiary = input<Beneficiary | null>(null);
  readonly places = input<BeneficiaryPlace[]>([]);
  readonly defaultPlaceId = input('');
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  /** L'intervistatore conferma di aver controllato i dati: senza, la nuova iscrizione non parte. */
  protected readonly checked = signal(false);

  protected readonly form = this.fb.group({
    birthDate: ['', Validators.required],
    place: ['', Validators.required],
    familySize: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    childrenCount: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
  });

  ngOnInit(): void {
    const beneficiary = this.beneficiary();
    if (beneficiary) {
      this.form.setValue({
        birthDate: beneficiary.birthDate ?? '',
        place: this.places().some((place) => place.documentId === beneficiary.placeId)
          ? beneficiary.placeId
          : '',
        familySize: beneficiary.familySize ?? 1,
        childrenCount: beneficiary.childrenCount ?? 0,
      });
    } else {
      const placeId = this.defaultPlaceId();
      this.form.controls.place.setValue(
        this.places().some((place) => place.documentId === placeId) ? placeId : '',
      );
    }
  }

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const beneficiary = this.beneficiary();
    if (!beneficiary && !this.checked()) {
      this.error.set('Conferma di aver verificato i dati prima di registrare il beneficiario.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const request = beneficiary
      ? this.api.put(`beneficiary-registry/${beneficiary.documentId}`, this.form.getRawValue())
      : this.api.post('beneficiary-registry', { ...this.form.getRawValue(), checked: true });
    request.subscribe({
      next: () => {
        this.saved.emit();
        this.dialog().nativeElement.close();
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(
          response.error?.error?.message ?? 'Impossibile salvare il beneficiario, riprova',
        );
      },
    });
  }
}
