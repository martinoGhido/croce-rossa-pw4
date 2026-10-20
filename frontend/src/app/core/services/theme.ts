import { Injectable, computed, signal } from '@angular/core';

export type ThemeChoice = 'light' | 'dark';

const STORAGE_KEY = 'ui_theme';

/**
 * Tema chiaro o scuro dell'interfaccia. Il chiaro è quello predefinito; lo scuro si attiva
 * solo dal selettore in alto. La scelta resta salvata nel browser e finisce in <html data-theme>.
 */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly choice = signal<ThemeChoice | null>(this.restore());

  readonly current = computed<ThemeChoice>(() => this.choice() ?? 'light');

  constructor() {
    this.apply(this.choice());
  }

  toggle(): void {
    const next: ThemeChoice = this.current() === 'dark' ? 'light' : 'dark';
    this.choice.set(next);
    this.apply(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Senza memoria del browser la scelta vale solo per questa sessione.
    }
  }

  private apply(choice: ThemeChoice | null): void {
    const root = document.documentElement;
    if (choice) root.dataset['theme'] = choice;
    else delete root.dataset['theme'];
  }

  private restore(): ThemeChoice | null {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch {
      return null;
    }
  }
}
