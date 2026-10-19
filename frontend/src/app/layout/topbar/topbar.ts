import { Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { roleLabel } from '@core/models/permissions';
import { Auth } from '@core/services/auth';
import { NotificationCenter } from '@core/services/notification-center';

// Ogni quanto si controlla se sono arrivate notifiche, anche restando sulla stessa pagina.
const UNREAD_REFRESH_MS = 60_000;

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-topbar',
  styleUrl: './topbar.scss',
  templateUrl: './topbar.html',
  host: {
    '(document:click)': 'closeIfOutside($event)',
    '(document:keydown.escape)': 'menuOpen.set(false)',
  },
})
export class Topbar {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly operator = this.auth.operator;
  protected readonly roleLabel = roleLabel;
  protected readonly menuOpen = signal(false);
  protected readonly unread = inject(NotificationCenter).unread;

  constructor() {
    const center = inject(NotificationCenter);
    center.refresh();
    // Il conteggio si aggiorna a ogni cambio pagina e a intervalli regolari.
    const navigation = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) center.refresh();
    });
    const timer = setInterval(() => center.refresh(), UNREAD_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => {
      navigation.unsubscribe();
      clearInterval(timer);
    });
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected closeIfOutside(event: Event): void {
    if (!this.element.nativeElement.contains(event.target as Node)) {
      this.menuOpen.set(false);
    }
  }

  protected logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
