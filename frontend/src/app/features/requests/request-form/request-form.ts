import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { REQUEST_MODE, RequestMode, quotaOf } from '../request';
import { RequestStore } from '../request-store';

/** Finestra per inviare una nuova richiesta a Metro. */
@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-request-form',
  styleUrl: './request-form.scss',
  templateUrl: './request-form.html',
})
export class RequestForm {
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(RequestStore);

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly modes = Object.entries(REQUEST_MODE) as [RequestMode, string][];
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    // Chi lavora in un negozio può chiedere merce solo per il proprio.
    place: [this.store.ownShop()?.documentId ?? '', Validators.required],
    product: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    mode: ['delivered' as RequestMode, Validators.required],
  });

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly product = computed(() =>
    this.store.freeProducts().find((product) => product.documentId === this.value().product),
  );
  protected readonly quota = computed(() => {
    const product = this.product();
    return product ? quotaOf(product, this.value().place) : null;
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
    this.store.create(this.form.getRawValue()).subscribe({
      next: () => this.dialog().nativeElement.close(),
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(this.store.message(response));
      },
    });
  }
}
