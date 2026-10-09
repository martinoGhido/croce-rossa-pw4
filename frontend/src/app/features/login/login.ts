import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '@core/services/auth';
import { PageTransition } from '@core/services/page-transition';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly transition = inject(PageTransition);

  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  protected readonly form = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected togglePassword(): void {
    this.showPassword.update((value) => !value);
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { username, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set('');

    this.auth.login(username.trim(), password).subscribe({
      next: () => this.transition.play(() => this.router.navigateByUrl('/home')),
      error: (response: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(this.errorMessage(response.status));
      },
    });
  }

  private errorMessage(status: number): string {
    switch (status) {
      case 400:
      case 401:
        return 'Nome utente o password non validi';
      case 429:
        return 'Troppi tentativi: riprova tra qualche minuto';
      default:
        return 'Impossibile contattare il server, riprova più tardi';
    }
  }
}
