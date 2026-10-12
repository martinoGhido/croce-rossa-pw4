import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';
import { Auth } from './auth';

const STORAGE_PREFIX = 'notifications_seen_';

/** Tiene il conto delle notifiche non ancora viste dall'operatore, per la campanella. */
@Injectable({ providedIn: 'root' })
export class NotificationCenter {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);

  readonly unread = signal(0);

  /** Istante fino a cui l'operatore ha già visto le notifiche, in formato ISO. */
  seenAt(): string {
    return localStorage.getItem(this.storageKey()) ?? new Date(0).toISOString();
  }

  refresh(): void {
    if (!this.auth.isLoggedIn()) {
      this.unread.set(0);
      return;
    }
    const since = this.seenAt();
    this.api.get<{ count: number }>('notifications/count', { since }).subscribe({
      // Se nel frattempo l'operatore ha aperto l'elenco, questo conteggio è superato.
      next: ({ count }) => {
        if (this.seenAt() === since) this.unread.set(count);
      },
      // Il conteggio è accessorio: se la chiamata fallisce la campanella resta com'è.
      error: () => undefined,
    });
  }

  /** Da chiamare quando l'operatore apre l'elenco: tutto ciò che c'è ora è visto. */
  markSeen(): void {
    localStorage.setItem(this.storageKey(), new Date().toISOString());
    this.unread.set(0);
  }

  // Il segno è per operatore, così sullo stesso computer ognuno ha il proprio.
  private storageKey(): string {
    return STORAGE_PREFIX + (this.auth.operator()?.documentId ?? '');
  }
}
