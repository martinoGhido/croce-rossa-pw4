import { Injectable, computed, inject, signal } from '@angular/core';
import { Operator } from '@core/models/operator';
import { Observable, map, tap } from 'rxjs';
import { Api } from './api';

const STORAGE_KEY = 'operator';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);

  private readonly current = signal<Operator | null>(this.restore());

  readonly operator = this.current.asReadonly();
  readonly isLoggedIn = computed(() => this.current() !== null);

  login(identifier: string, password: string): Observable<Operator> {
    return this.api.post<{ operator: Operator }>('operators/login', { identifier, password }).pipe(
      map((response) => response.operator),
      tap((operator) => {
        this.current.set(operator);
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(operator));
      }),
    );
  }

  logout(): void {
    this.current.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  private restore(): Operator | null {
    try {
      return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      return null;
    }
  }
}
