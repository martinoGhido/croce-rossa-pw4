import { Component, inject, signal } from '@angular/core';
import { Auth } from '@core/services/auth';
import { Sidebar } from '@layout/sidebar/sidebar';
import { Topbar } from '@layout/topbar/topbar';

type Tone = 'green' | 'blue' | 'red';

interface Notification {
  tone: Tone;
  kind: string;
  text: string;
  time: string;
}

interface Movement {
  date: string;
  time: string;
  tone: Tone;
  type: string;
  product: string;
  quantity: number;
  person: string;
  operator: string;
}

// Dati di esempio: verranno sostituiti dalle chiamate a Strapi.
@Component({
  imports: [Sidebar, Topbar],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly operator = inject(Auth).operator;

  protected readonly filters = ['Tutti', 'Prodotti', 'Codice beneficiario'];
  protected readonly activeFilter = signal(this.filters[0]);

  protected readonly notifications: Notification[] = [
    { tone: 'green', kind: 'RITIRO', text: 'il beneficiario/a 32617809 ha effettuato un ritiro.', time: 'Oggi 09:31' },
    { tone: 'red', kind: 'ESAURITO', text: 'Il prodotto ‘Omogenizzati’ risulta esaurito in magazzino.', time: 'Oggi 11:44' },
    { tone: 'blue', kind: 'INFORMAZIONE', text: 'Anna Maria è stata inserita come nuova utenza.', time: 'Ieri 08:21' },
    { tone: 'blue', kind: 'INFORMAZIONE', text: 'Carla è stata inserita come nuova utenza.', time: 'Ieri 08:19' },
    { tone: 'red', kind: 'ESAURITO', text: 'Il prodotto ‘Latte scremato’ risulta esaurito in magazzino.', time: 'Ieri 15:44' },
    { tone: 'green', kind: 'RITIRO', text: 'il beneficiario/a 83469272 ha effettuato un ritiro.', time: 'Ieri 18:55' },
  ];

  protected readonly movements: Movement[] = [
    { date: '8/10/2026', time: '16:43', tone: 'green', type: 'Ritiro', product: 'Riso', quantity: 6, person: '38950029', operator: 'Carlo Verdi' },
    { date: '8/10/2026', time: '12:02', tone: 'blue', type: 'Consegna', product: 'Kit Igienico', quantity: 3, person: '00378572', operator: 'Sofia Colombo' },
    { date: '8/10/2026', time: '10:20', tone: 'green', type: 'Ritiro', product: 'Tonno in scatola', quantity: 5, person: '19904659', operator: 'Giovanni Esposito' },
    { date: '7/10/2026', time: '17:11', tone: 'green', type: 'Ritiro', product: 'Legumi in Scatola', quantity: 2, person: '99573644', operator: 'Carlo Verdi' },
    { date: '7/10/2026', time: '15:39', tone: 'blue', type: 'Consegna', product: 'Passata di Pomodoro', quantity: 1, person: '00472953', operator: 'Sofia Colombo' },
    { date: '7/10/2026', time: '11:47', tone: 'red', type: 'Riassortimento', product: 'Olio extra vergine d’oliva', quantity: 7, person: '-', operator: 'Giacomo Polo' },
  ];
}
