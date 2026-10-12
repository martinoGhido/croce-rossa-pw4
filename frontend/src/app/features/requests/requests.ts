import { Component, computed, inject, signal } from '@angular/core';
import { CountUp } from '@shared/directives/count-up';
import {
  REQUEST_MODE,
  REQUEST_STATUS,
  RequestStatus,
  ShopRequest,
  formatDate,
  isOverQuota,
  totalPieces,
} from './request';
import { RequestDetail } from './request-detail/request-detail';
import { RequestForm } from './request-form/request-form';
import { RequestList } from './request-list/request-list';
import { RequestStore } from './request-store';

@Component({
  imports: [CountUp, RequestDetail, RequestForm, RequestList],
  providers: [RequestStore],
  selector: 'app-requests',
  styleUrl: './requests.scss',
  templateUrl: './requests.html',
})
export class Requests {
  protected readonly store = inject(RequestStore);

  protected readonly formOpen = signal(false);

  protected readonly pending = computed(() => this.withStatus('pending'));
  protected readonly approved = computed(() => this.withStatus('approved'));
  protected readonly preparing = computed(() => this.withStatus('preparing'));

  protected readonly overQuota = computed(() => this.pending().filter(isOverQuota).length);
  protected readonly approvedPieces = computed(() => this.pieces(this.approved()));
  protected readonly preparingPieces = computed(() => this.pieces(this.preparing()));

  /** Negozi che hanno inviato almeno una richiesta. */
  protected readonly activeShops = computed(
    () => new Set(this.store.requests().map((request) => request.shop?.documentId)).size,
  );

  /** Scarica le richieste filtrate in un CSV apribile con Excel. */
  protected export(): void {
    const rows = [
      ['Richiesta', 'Data', 'Negozio', 'Prodotti', 'Pezzi', 'Modalità', 'Stato'],
      ...this.store
        .filtered()
        .map((request) => [
          request.code,
          formatDate(request.createdDate),
          request.shop?.name ?? '',
          request.products.map((product) => product.name).join(', '),
          totalPieces(request),
          REQUEST_MODE[request.mode],
          REQUEST_STATUS[request.status].label,
        ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';'))
      .join('\r\n');

    const link = document.createElement('a');
    // Il BOM serve a Excel per riconoscere l'UTF-8.
    link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'richieste.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  private withStatus(status: RequestStatus): ShopRequest[] {
    return this.store.requests().filter((request) => request.status === status);
  }

  private pieces(requests: ShopRequest[]): number {
    return requests.reduce((sum, request) => sum + totalPieces(request), 0);
  }
}
