import { Component, computed, inject } from '@angular/core';
import { REQUEST_STATUS, RequestStatus, formatDate, totalPieces } from '../request';
import { PAGE_SIZE, RequestStore } from '../request-store';

@Component({
  selector: 'app-request-list',
  styleUrl: './request-list.scss',
  templateUrl: './request-list.html',
})
export class RequestList {
  protected readonly store = inject(RequestStore);

  protected readonly statuses = REQUEST_STATUS;
  protected readonly formatDate = formatDate;
  protected readonly totalPieces = totalPieces;

  protected readonly tabs: { id: RequestStatus | 'all'; label: string }[] = [
    { id: 'all', label: 'Tutte' },
    ...(Object.keys(REQUEST_STATUS) as RequestStatus[]).map((id) => ({
      id,
      label: REQUEST_STATUS[id].plural,
    })),
  ];

  protected readonly pages = computed(() =>
    Array.from({ length: this.store.pageCount() }, (_, index) => index + 1),
  );

  /** Intervallo mostrato nella pagina corrente, ad esempio "1–8". */
  protected readonly range = computed(() => {
    const first = (this.store.currentPage() - 1) * PAGE_SIZE + 1;
    return `${first}–${first + this.store.pageRows().length - 1}`;
  });
}
