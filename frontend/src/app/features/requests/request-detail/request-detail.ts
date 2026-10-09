import { Component } from '@angular/core';
import { REQUEST_STATUS } from '../request';

interface RequestedProduct {
  name: string;
  requested: number;
  quota: number;
  stock: number;
}

// Dati di esempio: verranno sostituiti dalle chiamate a Strapi.
@Component({
  selector: 'app-request-detail',
  styleUrl: './request-detail.scss',
  templateUrl: './request-detail.html',
})
export class RequestDetail {
  protected readonly status = REQUEST_STATUS.pending;

  protected readonly products: RequestedProduct[] = [
    { name: 'Pasta di semola 500 g', requested: 80, quota: 70, stock: 560 },
    { name: 'Passata di pomodoro 700 g', requested: 60, quota: 50, stock: 400 },
    { name: 'Latte UHT 1 l', requested: 60, quota: 50, stock: 400 },
    { name: 'Legumi in scatola 400 g', requested: 40, quota: 40, stock: 320 },
    { name: 'Olio extravergine 1 l', requested: 22, quota: 20, stock: 160 },
  ];

  protected readonly overQuota = this.products.filter((product) => product.requested > product.quota).length;
  protected readonly requestedTotal = this.products.reduce((sum, product) => sum + product.requested, 0);
  protected readonly quotaTotal = this.products.reduce((sum, product) => sum + product.quota, 0);
}
