import { DestroyRef, Directive, ElementRef, effect, inject, input, untracked } from '@angular/core';

const DURATION_MS = 900;

/**
 * Mostra un numero intero facendolo scorrere dal valore precedente a quello nuovo:
 * `<p [appCountUp]="total()"></p>`. Il testo dell'elemento viene scritto dalla direttiva.
 */
@Directive({ selector: '[appCountUp]' })
export class CountUp {
  readonly value = input.required<number>({ alias: 'appCountUp' });

  private readonly element: HTMLElement = inject(ElementRef).nativeElement;
  private shown = 0;
  private frame = 0;

  constructor() {
    this.render(0);
    effect(() => {
      const target = this.value();
      untracked(() => this.animateTo(target));
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private animateTo(target: number): void {
    cancelAnimationFrame(this.frame);
    const from = this.shown;
    if (from === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.render(target);
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / DURATION_MS);
      // Parte veloce e rallenta arrivando al valore.
      const eased = 1 - Math.pow(1 - progress, 3);
      this.render(Math.round(from + (target - from) * eased));
      if (progress < 1) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  private render(value: number): void {
    this.shown = value;
    this.element.textContent = value.toLocaleString('it-IT');
  }
}
