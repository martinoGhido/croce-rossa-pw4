import { Injectable, signal } from '@angular/core';

// Devono restare allineati alle durate in layout/page-transition/page-transition.scss.
const ENTER_MS = 950;
const HOLD_MS = 450;
const LEAVE_MS = 850;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

@Injectable({ providedIn: 'root' })
export class PageTransition {
  private readonly current = signal<'idle' | 'enter' | 'leave'>('idle');

  readonly phase = this.current.asReadonly();

  /** Copre la pagina, esegue la navigazione a schermo coperto e poi la scopre. */
  async play(navigate: () => Promise<unknown>): Promise<void> {
    if (this.current() !== 'idle') {
      await navigate();
      return;
    }

    this.current.set('enter');
    try {
      await wait(ENTER_MS);
      await Promise.all([navigate(), wait(HOLD_MS)]);
      this.current.set('leave');
      await wait(LEAVE_MS);
    } finally {
      this.current.set('idle');
    }
  }
}
