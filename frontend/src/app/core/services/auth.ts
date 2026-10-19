import { Injectable, computed, inject, signal } from '@angular/core';
import { Operator } from '@core/models/operator';
import { normalizeRole } from '@core/models/permissions';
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
      map((response) => this.normalizeOperator(response.operator)),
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
    const normalized = this.normalizeOperator(operator);
    this.current.set(normalized);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }

  private restore(): Operator | null {
    try {
      if (!sessionStorage.getItem(TOKEN_KEY)) return null;
      const operator = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Operator | null;
      if (!operator) return null;
      const normalized = this.normalizeOperator(operator);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    } catch {
      return null;
    }
  }

  private normalizeOperator(operator: Operator): Operator {
    return { ...operator, role: normalizeRole(operator.role) };
  }
}
