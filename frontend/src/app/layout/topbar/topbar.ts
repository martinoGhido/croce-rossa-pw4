import { Component, inject } from '@angular/core';
import { Auth } from '@core/services/auth';

@Component({
  selector: 'app-topbar',
  styleUrl: './topbar.scss',
  templateUrl: './topbar.html',
})
export class Topbar {
  protected readonly operator = inject(Auth).operator;
}
