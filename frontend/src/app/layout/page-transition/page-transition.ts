import { Component, inject } from '@angular/core';
import { PageTransition as PageTransitionService } from '@core/services/page-transition';

@Component({
  selector: 'app-page-transition',
  styleUrl: './page-transition.scss',
  templateUrl: './page-transition.html',
})
export class PageTransition {
  protected readonly phase = inject(PageTransitionService).phase;
}
