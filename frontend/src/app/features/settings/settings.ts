import { Component, computed, inject, signal } from '@angular/core';
import { can, roleOf } from '@core/models/permissions';
import { Api } from '@core/services/api';
import { Auth } from '@core/services/auth';

interface PlaceSetting {
  documentId: string;
  name: string;
  address: string;
  windowDays: number;
}

interface SettingsProfile {
  documentId: string;
  username: string;
  email: string;
  name: string;
  surname: string;
  role: string;
  place: { documentId: string; name: string } | null;
}

interface ProductSetting {
  documentId: string;
  name: string;
  category: string;
  unit: number;
  maxQuantity: number | null;
}

interface CategorySetting {
  documentId: string;
  name: string;
}

interface SettingsData {
  profile: SettingsProfile;
  places: PlaceSetting[];
  operators: SettingsProfile[];
  products: ProductSetting[];
  categories: CategorySetting[];
  summary: { products: number; categories: number; transferLimits: number; operators: number };
}

interface AppNotification {
  documentId: string;
  category: 'requests' | 'pickups' | 'beneficiaries' | 'warehouse';
  title: string;
  message: string;
  createdAt: string;
  operator: string | null;
  places: string[];
}

type SettingsSection = 'profile' | 'organization' | 'users' | 'notifications' | 'warehouse' | 'security' | 'backup';
type ProfileField = 'name' | 'surname' | 'email';

const NOTIFICATION_CATEGORIES = [
  { id: 'requests', label: 'Richieste e ordinazioni' },
  { id: 'pickups', label: 'Ritiri e distribuzioni' },
  { id: 'beneficiaries', label: 'Beneficiari' },
  { id: 'warehouse', label: 'Magazzino' },
] as const;

@Component({
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);

  protected readonly operator = this.auth.operator;
  protected readonly canEditSettings = computed(() => {
    const role = this.operator()?.role?.trim().replace(/,+$/, '').trim();
    return role === 'super-admin';
  });
  protected readonly canManageStaff = computed(() => can(this.operator(), 'manageStaff'));
  protected readonly isShopAdmin = computed(
    () => this.operator()?.role?.trim().replace(/,+$/, '').trim() === 'admin-sede',
  );
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly data = signal<SettingsData | null>(null);
  protected readonly section = signal<SettingsSection>('profile');
  protected readonly resettingPasswordFor = signal<string | null>(null);
  protected readonly resetPasswordDraft = signal('');
  protected readonly profileDraft = signal({ name: '', surname: '', email: '' });
  protected readonly selectedPlaceId = signal('');
  protected readonly windowDays = signal(30);
  protected readonly notifications = signal<AppNotification[]>([]);
  protected readonly notificationCategories = NOTIFICATION_CATEGORIES;
  protected readonly notificationCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const item of this.notifications()) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return counts;
  });
  protected readonly selectedPlace = computed(
    () => this.data()?.places.find((place) => place.documentId === this.selectedPlaceId()) ?? null,
  );
  protected readonly summary = computed(
    () => this.data()?.summary ?? { products: 0, categories: 0, transferLimits: 0, operators: 0 },
  );
  protected readonly initials = computed(() => {
    const profile = this.data()?.profile;
    return `${profile?.name?.[0] ?? ''}${profile?.surname?.[0] ?? ''}`.toLocaleUpperCase('it') || 'OP';
  });

  constructor() {
    if (this.isShopAdmin()) this.section.set('users');
    else if (!this.canManageStaff()) this.section.set('security');
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    this.feedback.set('');
    this.api.get<{ data: SettingsData }>('settings').subscribe({
      next: ({ data }) => {
        this.data.set(data);
        this.profileDraft.set({ name: data.profile.name ?? '', surname: data.profile.surname ?? '', email: data.profile.email ?? '' });
        const placeId = data.places.some((place) => place.documentId === this.selectedPlaceId())
          ? this.selectedPlaceId()
          : data.places[0]?.documentId ?? '';
        this.selectedPlaceId.set(placeId);
        this.windowDays.set(data.places.find((place) => place.documentId === placeId)?.windowDays ?? 30);
        this.loading.set(false);
      },
      error: (response) => {
        this.loading.set(false);
        this.error.set(response.error?.error?.message ?? (response.status === 0
          ? 'Impossibile contattare il server. Verifica che Strapi sia avviato.'
          : 'Impossibile caricare le impostazioni. Aggiorna il server Strapi e riprova.'));
      },
    });
    if (this.canManageStaff() && !this.isShopAdmin()) {
      this.api.get<{ notifications: AppNotification[] }>('notifications').subscribe({
        next: ({ notifications }) => this.notifications.set(notifications ?? []),
      });
    }
  }

  protected setSection(section: SettingsSection): void {
    this.section.set(section);
    this.feedback.set('');
    this.error.set('');
  }

  protected updateProfileField(field: ProfileField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.profileDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected saveProfile(event: SubmitEvent): void {
    event.preventDefault();
    const draft = this.profileDraft();
    if (!draft.name.trim() || !draft.surname.trim() || !draft.email.trim()) {
      this.error.set('Completa nome, cognome e email.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.feedback.set('');
    this.api.put<{ data: SettingsProfile }>('settings/profile', draft).subscribe({
      next: ({ data: profile }) => {
        this.data.update((data) => data ? { ...data, profile } : data);
        this.profileDraft.set({ name: profile.name, surname: profile.surname, email: profile.email });
        this.auth.updateOperator(profile);
        this.saving.set(false);
        this.feedback.set('Profilo aggiornato.');
      },
      error: (response) => this.fail(response, 'Non è stato possibile aggiornare il profilo.'),
    });
  }

  protected selectPlace(event: Event): void {
    const placeId = (event.target as HTMLSelectElement).value;
    this.selectedPlaceId.set(placeId);
    this.windowDays.set(this.data()?.places.find((place) => place.documentId === placeId)?.windowDays ?? 30);
    this.feedback.set('');
  }

  protected updateWindowDays(event: Event): void {
    this.windowDays.set((event.target as HTMLInputElement).valueAsNumber);
    this.feedback.set('');
  }

  protected savePickupWindow(event: SubmitEvent): void {
    event.preventDefault();
    const placeId = this.selectedPlaceId();
    const windowDays = this.windowDays();
    if (!placeId || !Number.isInteger(windowDays) || windowDays < 1) {
      this.error.set('Inserisci un numero intero di giorni maggiore di zero.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.feedback.set('');
    this.api.put('settings/pickup-window', { placeId, windowDays }).subscribe({
      next: () => {
        this.data.update((data) => data ? {
          ...data,
          places: data.places.map((place) => place.documentId === placeId ? { ...place, windowDays } : place),
        } : data);
        this.saving.set(false);
        this.feedback.set('Intervallo tra i ritiri aggiornato.');
      },
      error: (response) => this.fail(response, 'Non è stato possibile salvare l’intervallo.'),
    });
  }

  protected savePassword(event: SubmitEvent): void {
    event.preventDefault();
    const formElement = event.currentTarget as HTMLFormElement;
    const form = new FormData(formElement);
    const currentPassword = String(form.get('currentPassword') ?? '');
    const newPassword = String(form.get('newPassword') ?? '');
    const confirmation = String(form.get('confirmation') ?? '');
    if (newPassword.length < 8) {
      this.error.set('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }
    if (newPassword !== confirmation) {
      this.error.set('Le password nuove non coincidono.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.feedback.set('');
    this.api.put('settings/password', { currentPassword, newPassword }).subscribe({
      next: () => {
        formElement.reset();
        this.saving.set(false);
        this.feedback.set('Password aggiornata.');
      },
      error: (response) => this.fail(response, 'Non è stato possibile aggiornare la password.'),
    });
  }

  protected canResetOperatorPassword(operator: SettingsProfile): boolean {
    if (!this.canManageStaff()) return false;
    if (roleOf(this.operator()) === 'super-admin') return true;
    return ['intervistatore', 'operatore'].includes(roleOf(operator));
  }

  protected togglePasswordReset(operatorId: string): void {
    this.resettingPasswordFor.set(
      this.resettingPasswordFor() === operatorId ? null : operatorId,
    );
    this.resetPasswordDraft.set('');
    this.error.set('');
    this.feedback.set('');
  }

  protected updateResetPassword(event: Event): void {
    this.resetPasswordDraft.set((event.target as HTMLInputElement).value);
  }

  protected resetOperatorPassword(event: SubmitEvent, operatorId: string): void {
    event.preventDefault();
    const newPassword = this.resetPasswordDraft();
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72) {
      this.error.set('La password deve contenere almeno 8 caratteri e non superare 72 byte.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.feedback.set('');
    this.api.put(`settings/operators/${encodeURIComponent(operatorId)}/password`, { newPassword }).subscribe({
      next: () => {
        this.saving.set(false);
        this.resettingPasswordFor.set(null);
        this.resetPasswordDraft.set('');
        this.feedback.set('Password dell’operatore aggiornata.');
      },
      error: (response) => this.fail(response, 'Non è stato possibile aggiornare la password dell’operatore.'),
    });
  }

  protected exportData(): void {
    const data = this.data();
    if (!data) return;
    const snapshot = { exportedAt: new Date().toISOString(), application: 'Gruppo 4 Croce', data, notifications: this.notifications() };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gruppo-4-croce-esportazione-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    this.feedback.set('Esportazione JSON scaricata.');
  }

  protected roleLabel(role: string | null | undefined): string {
    const labels: Record<string, string> = {
      'super-admin': 'Super amministratore',
      'admin-croce rossa': 'Amministratore Croce Rossa',
      'admin-sede': 'Amministratore sede',
      intervistatore: 'Intervistatore',
      operatore: 'Operatore',
    };
    return labels[(role ?? '').replace(/,+$/, '').trim()] ?? 'Ruolo non assegnato';
  }

  protected formatDate(value: string): string {
    return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
  }

  private fail(response: any, fallback: string): void {
    this.saving.set(false);
    this.error.set(response.error?.error?.message ?? fallback);
  }
}