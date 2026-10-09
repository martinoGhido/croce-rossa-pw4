import { Component, ElementRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '@core/services/auth';

@Component({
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
  protected readonly menuOpen = signal(false);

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
