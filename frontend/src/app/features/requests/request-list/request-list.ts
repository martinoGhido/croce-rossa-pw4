import { Component, signal } from '@angular/core';
import { REQUEST_STATUS, RequestStatus } from '../request';

interface RequestRow {
  id: string;
  date: string;
  shop: string;
  people: number;
  products: number;
  pieces: number;
  status: RequestStatus;
}

// Dati di esempio: verranno sostituiti dalle chiamate a Strapi.
@Component({
  selector: 'app-request-list',
  styleUrl: './request-list.scss',
  templateUrl: './request-list.html',
})
export class RequestList {
  protected readonly statuses = REQUEST_STATUS;

  protected readonly tabs = [
    { label: 'Tutte', count: 11 },
    { label: 'In attesa', count: 3 },
    { label: 'Approvate', count: 4 },
    { label: 'In preparazione', count: 2 },
    { label: 'Consegnate', count: 1 },
    { label: 'Rifiutate', count: 1 },
  ];
  protected readonly activeTab = signal(this.tabs[0].label);

  protected readonly selectedId = 'RIC-0418';

  protected readonly requests: RequestRow[] = [
    { id: 'RIC-0418', date: '07/10/2025 · 09:12', shop: 'Emporio Solidale Nord', people: 184, products: 5, pieces: 262, status: 'pending' },
    { id: 'RIC-0417', date: '07/10/2025 · 08:40', shop: 'Bottega Solidale San Marco', people: 152, products: 6, pieces: 176, status: 'pending' },
    { id: 'RIC-0416', date: '06/10/2025 · 17:55', shop: 'Emporio Quartiere Est', people: 208, products: 7, pieces: 286, status: 'pending' },
    { id: 'RIC-0415', date: '06/10/2025 · 16:20', shop: 'Punto Distribuzione Centro', people: 96, products: 4, pieces: 108, status: 'approved' },
    { id: 'RIC-0414', date: '06/10/2025 · 15:02', shop: 'Emporio Solidale Sud', people: 168, products: 6, pieces: 210, status: 'approved' },
    { id: 'RIC-0413', date: '06/10/2025 · 11:30', shop: 'Dispensa Solidale Il Ponte', people: 120, products: 5, pieces: 132, status: 'preparing' },
    { id: 'RIC-0412', date: '04/10/2025 · 10:14', shop: 'Bottega Solidale Ovest', people: 136, products: 5, pieces: 170, status: 'delivered' },
    { id: 'RIC-0411', date: '03/10/2025 · 16:48', shop: 'Emporio Solidale Stazione', people: 104, products: 3, pieces: 196, status: 'rejected' },
  ];
}
