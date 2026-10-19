import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLE_LABEL, Role } from '@core/models/permissions';
import { Api } from '@core/services/api';

interface StaffMember {
  documentId: string;
  username: string;
  email: string;
  name: string;
  firstName: string;
  surname: string;
  role: Role;
  place: string | null;
  placeId: string;
  editable: boolean;
}

/** Un ruolo che l'operatore può assegnare e le sedi in cui può farlo. */
interface StaffOption {
  role: Role;
  places: { documentId: string; name: string }[];
}

const ROLE_TONE: Record<Role, string> = {
  'super-admin': 'red',
  'admin-croce rossa': 'amber',
  'admin-sede': 'blue',
  intervistatore: 'green',
  operatore: 'slate',
};

/** Account del personale: chi può accedere e con quale ruolo. */
@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-staff',
  styleUrl: './staff.scss',
  templateUrl: './staff.html',
})
export class Staff {
  private readonly api = inject(Api);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly roles = ROLE_LABEL;
  protected readonly tones = ROLE_TONE;

  protected readonly staff = signal<StaffMember[]>([]);
  protected readonly editingMember = signal<StaffMember | null>(null);
  /** Solo i ruoli per cui esiste almeno una sede assegnabile. */
  protected readonly options = signal<StaffOption[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    surname: ['', Validators.required],
    username: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.minLength(4)],
    role: ['' as Role | '', Validators.required],
    place: [''],
  });

  private readonly role = toSignal(this.form.controls.role.valueChanges, { initialValue: '' });
  protected readonly editOptions = computed(() => {
    const member = this.editingMember();
    const options = this.options();
    if (!member?.placeId || options.some((option) =>
      option.role === member.role && option.places.some((place) => place.documentId === member.placeId),
    )) return options;
    return [...options, {
      role: member.role,
      places: [{ documentId: member.placeId, name: member.place ?? 'Sede attuale' }],
    }];
  });
  /** Sedi in cui si può creare un account con il ruolo scelto. */
  protected readonly places = computed(
    () => this.editOptions().find((option) => option.role === this.role())?.places ?? [],
  );

  constructor() {
    this.load();
    // Cambiando ruolo cambiano le sedi ammesse: se è una sola viene scelta da sé.
    this.form.controls.role.valueChanges.subscribe(() => {
      const places = this.places();
      this.form.controls.place.setValue(places.length === 1 ? places[0].documentId : '');
    });
  }

  protected load(): void {
    this.api.get<{ staff: StaffMember[]; options: StaffOption[] }>('staff').subscribe({
      next: ({ staff, options }) => {
        this.staff.set(staff);
        this.options.set(options.filter((option) => option.places.length));
        this.loading.set(false);
        this.error.set('');
      },
      error: (response: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.message(response));
      },
    });
  }

  protected open(): void {
    this.editingMember.set(null);
    this.form.reset();
    this.form.controls.role.setValue(this.options()[0]?.role ?? '');
    this.formError.set('');
    this.dialog().nativeElement.showModal();
  }

  protected edit(member: StaffMember): void {
    if (!member.editable) return;
    this.editingMember.set(member);
    this.form.reset({
      name: member.firstName,
      surname: member.surname,
      username: member.username,
      email: member.email,
      password: '',
      role: member.role,
      place: member.placeId,
    });
    this.formError.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
    this.editingMember.set(null);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (!this.editingMember() && (!this.form.controls.password.value || !this.form.controls.place.value)) {
      this.formError.set('Inserisci una password provvisoria e seleziona una sede.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    const member = this.editingMember();
    const value = this.form.getRawValue();
    const payload = { ...value, ...(member && !value.password ? { password: undefined } : {}) };
    const request = member
      ? this.api.put(`staff/${encodeURIComponent(member.documentId)}`, payload)
      : this.api.post('staff', payload);
    request.subscribe({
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

  protected remove(member: StaffMember): void {
    if (!member.editable || !window.confirm(`Eliminare l’account di ${member.name}?`)) return;
    this.saving.set(true);
    this.error.set('');
    this.api.delete(`staff/${encodeURIComponent(member.documentId)}`).subscribe({
      next: () => {
        this.saving.set(false);
        this.load();
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(this.message(response));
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
