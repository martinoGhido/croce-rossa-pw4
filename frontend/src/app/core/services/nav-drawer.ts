import { Injectable, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';

/**
 * Menu laterale su tablet e telefono: il pulsante sta nella barra in alto, il menu nella
 * barra laterale. È solo stato dell'interfaccia: si chiude da solo quando si cambia pagina.
 */
@Injectable({ providedIn: 'root' })
export class NavDrawer {
  readonly open = signal(false);

  constructor() {
    inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationStart) this.open.set(false);
    });
  }

  toggle(): void {
    this.open.update((open) => !open);
  }

  close(): void {
    this.open.set(false);
  }
}
