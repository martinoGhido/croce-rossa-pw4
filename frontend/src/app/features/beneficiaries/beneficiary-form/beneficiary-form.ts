import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api } from '@core/services/api';

/** Finestra per registrare un'iscrizione, che resta in attesa di verifica. */
@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-beneficiary-form',
  styleUrl: './beneficiary-form.scss',
  templateUrl: './beneficiary-form.html',
})
export class BeneficiaryForm {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(Api);

  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    birthDate: ['', Validators.required],
    familySize: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    childrenCount: [0, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api.post('beneficiary-registry', this.form.getRawValue()).subscribe({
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
