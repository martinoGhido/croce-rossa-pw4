import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api } from '@core/services/api';
import { Auth } from '@core/services/auth';
import { NotificationCenter } from '@core/services/notification-center';
import { CountUp } from '@shared/directives/count-up';
import {
  AppNotification,
  NOTIFICATION_CATEGORY,
  NOTIFICATION_TONE,
  NotificationCategory,
  dayLabel,
  initialsOf,
  isToday,
  relativeTime,
  timeOf,
} from './notification';

const REFRESH_MS = 30_000;

@Component({
  imports: [CountUp],
  selector: 'app-notifications',
  styleUrl: './notifications.scss',
  templateUrl: './notifications.html',
})
export class Notifications {
  private readonly api = inject(Api);
  private readonly center = inject(NotificationCenter);

  protected readonly operator = inject(Auth).operator;
  protected readonly tones = NOTIFICATION_TONE;
  protected readonly kinds = NOTIFICATION_CATEGORY;
  protected readonly timeOf = timeOf;
  protected readonly initialsOf = initialsOf;
  protected readonly categories = Object.keys(NOTIFICATION_CATEGORY) as NotificationCategory[];

  protected readonly notifications = signal<AppNotification[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly category = signal<NotificationCategory | ''>('');
  protected readonly place = signal('');
  /** Momento dell'ultimo aggiornamento: fa avanzare i "5 minuti fa". */
  private readonly now = signal(Date.now());

  /** Fino a quando l'operatore aveva già visto le notifiche prima di aprire la pagina. */
  private readonly seenBefore = this.center.seenAt();

  // Nell'enum di Strapi i ruoli hanno una virgola finale.
  protected readonly seesEverything = computed(
    () => (this.operator()?.role ?? '').replace(/,+$/, '').trim() === 'super-admin',
  );
  /** Sedi presenti nelle notifiche, per il filtro di chi le vede tutte. */
  protected readonly places = computed(() =>
    [...new Set(this.notifications().flatMap((item) => item.places))].sort((a, b) =>
      a.localeCompare(b, 'it'),
    ),
  );

  private readonly inPlace = computed(() => {
    const place = this.place();
    return place
      ? this.notifications().filter((item) => item.places.includes(place))
      : this.notifications();
  });
  protected readonly counts = computed(() => {
    const counts: Record<string, number> = { '': this.inPlace().length };
    for (const item of this.inPlace()) counts[item.category] = (counts[item.category] ?? 0) + 1;
    return counts;
  });

  protected readonly newCount = computed(
    () => this.inPlace().filter((item) => this.isNew(item)).length,
  );
  protected readonly todayCount = computed(
    () => this.inPlace().filter((item) => isToday(item.createdAt)).length,
  );
  /** Notifiche che richiedono attenzione: ritiri segnalati, richieste rifiutate, prodotti eliminati. */
  protected readonly warningCount = computed(
    () => this.inPlace().filter((item) => item.tone === 'warning').length,
  );

  /** Notifiche filtrate e raggruppate per giorno, dalla più recente. */
  protected readonly days = computed(() => {
    const category = this.category();
    const days: { label: string; items: AppNotification[] }[] = [];
    for (const item of this.inPlace()) {
      if (category && item.category !== category) continue;
      const label = dayLabel(item.createdAt);
      if (days.at(-1)?.label !== label) days.push({ label, items: [] });
      days.at(-1)!.items.push(item);
    }
    return days;
  });

  constructor() {
    this.load();
    // La pagina resta aggiornata da sola mentre è aperta.
    const timer = setInterval(() => this.load(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected load(): void {
    this.api.get<{ notifications: AppNotification[] }>('notifications').subscribe({
      next: ({ notifications }) => {
        this.notifications.set(notifications);
        this.now.set(Date.now());
        this.loading.set(false);
        this.error.set('');
        // Aprire l'elenco equivale a vederle: la campanella si spegne.
        this.center.markSeen();
      },
      error: (response: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(
          response.error?.error?.message ??
            (response.status === 0
              ? 'Impossibile contattare il server, riprova più tardi'
              : 'Si è verificato un errore, riprova'),
        );
      },
    });
  }

  /** Arrivata dopo l'ultima volta che l'operatore ha aperto le notifiche. */
  protected isNew(item: AppNotification): boolean {
    return item.createdAt > this.seenBefore;
  }

  protected when(item: AppNotification): string {
    return relativeTime(item.createdAt, this.now());
  }
}
