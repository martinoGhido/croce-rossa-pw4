import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Permission, can } from '@core/models/permissions';
import { Auth } from '@core/services/auth';
import { NavDrawer } from '@core/services/nav-drawer';

interface NavItem {
  label: string;
  icon: string;
  link: string;
  adminOnly?: boolean;
  /** Se indicato, la voce compare solo a chi ha questo permesso. */
  permission?: Permission;
}

const ORDER_PREFIX = 'sidebar_order_';
const MOVE_MS = 220;

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
  host: {
    '(document:keydown.escape)': 'drawer.close()',
  },
})
export class Sidebar {
  private readonly auth = inject(Auth);
  private readonly injector = inject(Injector);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Menu a scomparsa su tablet e telefono (solo interfaccia). */
  protected readonly drawer = inject(NavDrawer);
  private readonly allItems: NavItem[] = [
    { label: 'Home', icon: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', link: '/home' },
    {
      label: 'Dashboard',
      icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
      link: '/dashboard',
      permission: 'viewDashboard',
    },
    {
      label: 'Magazzino',
      icon: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
      link: '/magazzino',
      permission: 'viewWarehouse',
    },
    { label: 'Ordinazioni', icon: 'M4 5h16v14H4zM8 9h8M8 13h5', link: '/ordinazioni', adminOnly: true },
    {
      label: 'Richieste',
      icon: 'M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h6',
      link: '/richieste',
      permission: 'viewRequests',
    },
    {
      label: 'Beneficiari',
      icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.1a4 4 0 0 1 0 7.8M22 21c0-3-1.5-5-4-5.7',
      link: '/beneficiari',
    },
    {
      label: 'Personale',
      icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
      link: '/personale',
      permission: 'manageStaff',
    },
  ];

  /** Ordine scelto dall'operatore, come elenco di indirizzi; vuoto finché non riordina. */
  private readonly order = signal<string[]>(this.restoreOrder());

  /** Voce che si sta trascinando. */
  protected readonly dragging = signal<string | null>(null);
  /** Dopo il primo spostamento le voci non ripetono l'animazione di ingresso. */
  protected readonly reordered = signal(false);
  /** Annuncio per i lettori di schermo dopo uno spostamento da tastiera. */
  protected readonly announcement = signal('');

  protected readonly items = computed(() => {
    const role = this.auth.operator()?.role?.replace(/,+$/, '').trim();
    const allowed = this.allItems.filter(
      (item) =>
        (!item.adminOnly || role === 'admin-sede') &&
        (!item.permission || can(this.auth.operator(), item.permission)),
    );
    // Le voci mai ordinate restano in coda, nella posizione predefinita.
    const position = (item: NavItem) => {
      const index = this.order().indexOf(item.link);
      return index < 0 ? this.order().length + this.allItems.indexOf(item) : index;
    };
    return [...allowed].sort((a, b) => position(a) - position(b));
  });

  protected dragStart(event: DragEvent, item: NavItem): void {
    this.dragging.set(item.link);
    this.reordered.set(true);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  /** Mentre si trascina, la voce prende subito il posto di quella su cui passa. */
  protected dragOver(event: DragEvent, target?: NavItem): void {
    const dragged = this.dragging();
    if (!dragged) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (target && target.link !== dragged) {
      this.move(dragged, this.items().indexOf(target));
    }
  }

  protected drop(event: DragEvent): void {
    // Senza questo alcuni browser aprirebbero il collegamento rilasciato.
    if (this.dragging()) event.preventDefault();
  }

  protected dragEnd(): void {
    this.dragging.set(null);
    this.saveOrder();
  }

  /** Alt + freccia su o giù sposta la voce anche senza mouse. */
  protected shift(event: Event, item: NavItem, step: number): void {
    const index = this.items().indexOf(item) + step;
    if (index < 0 || index >= this.items().length) return;
    event.preventDefault();
    this.reordered.set(true);
    this.move(item.link, index);
    this.saveOrder();
    this.announcement.set(`${item.label} spostata in posizione ${index + 1} di ${this.items().length}`);
    // Il riordino sposta l'elemento nella pagina: il fuoco deve restargli sopra.
    const target = event.currentTarget as HTMLElement;
    afterNextRender(() => target.focus(), { injector: this.injector });
  }

  private move(link: string, index: number): void {
    const links = this.items().map((item) => item.link);
    const from = links.indexOf(link);
    if (from < 0 || from === index) return;

    const before = this.positions();
    links.splice(index, 0, ...links.splice(from, 1));
    this.order.set(links);
    // Le voci scivolano dalla vecchia posizione alla nuova invece di saltare.
    afterNextRender(() => this.slide(before), { injector: this.injector });
  }

  private positions(): Map<Element, number> {
    const elements = this.element.nativeElement.querySelectorAll('nav .nav-item');
    return new Map([...elements].map((element) => [element, element.getBoundingClientRect().top]));
  }

  private slide(before: Map<Element, number>): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [element, top] of this.positions()) {
      const delta = (before.get(element) ?? top) - top;
      if (delta) {
        element.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], {
          duration: MOVE_MS,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        });
      }
    }
  }

  // L'ordine è per operatore, così sullo stesso computer ognuno ha il proprio.
  private storageKey(): string {
    return ORDER_PREFIX + (this.auth.operator()?.documentId ?? '');
  }

  private restoreOrder(): string[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey()) ?? '[]');
      return Array.isArray(saved) ? saved.filter((link) => typeof link === 'string') : [];
    } catch {
      return [];
    }
  }

  private saveOrder(): void {
    try {
      localStorage.setItem(this.storageKey(), JSON.stringify(this.items().map((item) => item.link)));
    } catch {
      // Se il browser non permette di salvare, l'ordine vale solo per questa sessione.
    }
  }
}
