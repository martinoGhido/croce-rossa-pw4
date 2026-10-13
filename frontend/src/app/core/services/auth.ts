import { Injectable, computed, inject, signal } from '@angular/core';
import { Operator } from '@core/models/operator';
import { Observable, map, tap } from 'rxjs';
import { Api } from './api';

const STORAGE_KEY = 'operator';
const TOKEN_KEY = 'operator_token';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);

  private readonly current = signal<Operator | null>(this.restore());

  readonly operator = this.current.asReadonly();
  readonly isLoggedIn = computed(() => this.current() !== null);

  login(identifier: string, password: string): Observable<Operator> {
    return this.api.post<{ operator: Operator; token: string }>('operators/login', { identifier, password }).pipe(
      tap(({ token }) => sessionStorage.setItem(TOKEN_KEY, token)),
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
    sessionStorage.removeItem(TOKEN_KEY);
  }
  
  updateOperator(operator: Operator): void {
    this.current.set(operator);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(operator));
  }

  private restore(): Operator | null {
    try {
      if (!sessionStorage.getItem(TOKEN_KEY)) return null;
      return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    } catch {
      return null;
    }
  }
}
