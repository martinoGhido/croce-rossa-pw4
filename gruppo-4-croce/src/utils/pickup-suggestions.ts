/**
 * Consiglia cosa consegnare a un beneficiario in base a età, nucleo familiare e ritiri precedenti.
 * Sono regole semplici e spiegabili: ogni consiglio porta con sé i motivi, che l'operatore legge.
 */

export interface Person {
  age: number | null;
  familySize: number;
  childrenCount: number;
}

export interface StockLine {
  documentId: string;
  name: string;
  category: string;
  quantity: number;
}

export interface PastPickup {
  date: string;
  items: { product: string; quantity: number }[];
}

export interface Suggestion {
  product: string;
  name: string;
  quantity: number;
  reasons: string[];
}

const MAX_SUGGESTIONS = 8;
// Ritiri recenti su cui si misurano le abitudini.
const HABIT_PICKUPS = 6;
// I prodotti per l'igiene durano: non si ripropongono se ritirati da meno di questi giorni.
const HYGIENE_DAYS = 30;
const ELDERLY_AGE = 70;

type Kind = 'baby' | 'hygiene' | 'condiment' | 'milk' | 'staple';

// La prima regola che riconosce categoria o nome decide il tipo di prodotto.
const KINDS: [Kind, RegExp][] = [
  ['baby', /infanzia|omogeneizz|pannolin|latte in polvere/i],
  ['hygiene', /igiene|sapone|dentifricio|carta igienica|detersivo|shampoo|assorbent/i],
  ['condiment', /condiment|olio|sale |aceto|zucchero/i],
];
// Il latte si riconosce solo dal nome: la categoria "Latte e colazione" contiene anche altro.
const MILK = /\blatte\b/i;

// Confezioni grandi: ne basta una per bambino.
const BULKY_BABY = /pannolin|polvere/i;
// Prodotti che non richiedono preparazione, più adatti a una persona anziana.
const READY_TO_EAT = /legumi|tonno|biscott|latte|confettura|passata|pelati/i;

const PRIORITY: Record<Kind, number> = { baby: 4, staple: 3, milk: 3, condiment: 2, hygiene: 2 };

const kindOf = (line: StockLine): Kind =>
  KINDS.find(([, pattern]) => pattern.test(`${line.category} ${line.name} `))?.[0] ??
  (MILK.test(line.name) ? 'milk' : 'staple');

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const italianDate = (iso: string): string => iso.split('-').reverse().join('/');
const people = (count: number): string => (count === 1 ? '1 persona' : `${count} persone`);

export function suggestPickup(
  person: Person,
  stock: StockLine[],
  history: PastPickup[],
  today: string,
): Suggestion[] {
  const family = Math.max(1, person.familySize);
  const children = Math.max(0, person.childrenCount);
  const elderly = person.age !== null && person.age >= ELDERLY_AGE;
  const recent = history.slice(0, HABIT_PICKUPS);

  const scored = stock
    .filter((line) => line.quantity > 0)
    .map((line) => {
      const kind = kindOf(line);
      const reasons: string[] = [];
      let quantity = 0;
      let score = PRIORITY[kind];

      if (kind === 'baby') {
        // I prodotti per l'infanzia servono solo se nel nucleo ci sono minori.
        if (!children) return null;
        quantity = BULKY_BABY.test(line.name) ? children : children * 2;
        reasons.push(children === 1 ? 'Per il minore del nucleo' : `Per i ${children} minori del nucleo`);
      } else if (kind === 'hygiene') {
        const last = history.find((pickup) => pickup.items.some((item) => item.product === line.documentId));
        if (last && daysBetween(last.date, today) < HYGIENE_DAYS) return null;
        quantity = Math.ceil(family / 3);
        reasons.push(`1 ogni 3 persone, per un nucleo di ${people(family)}`);
        if (last) reasons.push(`Ultimo ritiro il ${italianDate(last.date)}`);
      } else if (kind === 'condiment') {
        quantity = Math.ceil(family / 4);
        reasons.push(`1 ogni 4 persone, per un nucleo di ${people(family)}`);
      } else if (kind === 'milk') {
        quantity = Math.min(8, family * 2);
        reasons.push(`2 a persona, per un nucleo di ${people(family)}`);
      } else {
        quantity = Math.min(6, family);
        reasons.push(`1 a persona, per un nucleo di ${people(family)}`);
      }

      // Abitudini: ciò che ha preso spesso viene proposto per primo.
      const times = recent.filter((pickup) =>
        pickup.items.some((item) => item.product === line.documentId),
      ).length;
      if (times) {
        score += (times / recent.length) * 3;
        reasons.push(
          recent.length === 1
            ? 'Lo ha preso nell\'ultimo ritiro'
            : `Lo ha preso in ${times} degli ultimi ${recent.length} ritiri`,
        );
      } else if (history.length) {
        reasons.push('Non lo ha ancora ritirato');
      }

      if (elderly && kind !== 'baby' && kind !== 'hygiene') {
        if (READY_TO_EAT.test(line.name)) {
          score += 1;
          reasons.push(`Pronto da consumare, indicato a ${person.age} anni`);
        } else if (kind === 'staple') {
          score -= 1;
        }
      }

      if (quantity > line.quantity) {
        quantity = line.quantity;
        reasons.push(`In negozio ne restano ${line.quantity}`);
      }

      return { score, suggestion: { product: line.documentId, name: line.name, quantity, reasons } };
    })
    .filter((entry) => entry !== null);

  return scored
    .sort((a, b) => b.score - a.score || a.suggestion.name.localeCompare(b.suggestion.name, 'it'))
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.suggestion);
}
