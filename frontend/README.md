# Gruppo 4 Croce - Frontend

Frontend del progetto, realizzato con [Angular 22](https://angular.dev) (componenti standalone, SCSS, zoneless). I dati arrivano dal backend Strapi nella cartella `../gruppo-4-croce`.

## Requisiti

- Node.js 22.22 o superiore, oppure 24.15 o superiore
- npm (incluso in Node.js)

## Primo avvio

Dalla cartella `frontend`:

```
npm install
npm start
```

L'app si apre su http://localhost:4200 e si ricarica da sola a ogni modifica.

Per vedere i dati serve anche il backend avviato: in un altro terminale, dalla cartella `gruppo-4-croce`, lancia `npm run develop`.

## Struttura delle cartelle

```
src/
├── app/
│   ├── core/            Codice usato da tutta l'app, in un'unica istanza
│   │   ├── services/    Servizi globali (api.ts parla con Strapi)
│   │   ├── models/      Interfacce e tipi dei dati
│   │   ├── guards/      Protezione delle rotte
│   │   └── interceptors/  Interceptor HTTP (token, errori)
│   ├── features/        Una cartella per ogni pagina o funzionalità
│   │   ├── home/
│   │   └── not-found/
│   ├── layout/          Struttura fissa della pagina
│   │   ├── header/
│   │   └── footer/
│   ├── shared/          Pezzi riutilizzabili in più feature
│   │   ├── components/
│   │   ├── directives/
│   │   └── pipes/
│   ├── app.ts           Componente radice: header, pagina, footer
│   ├── app.config.ts    Provider globali (router, HttpClient)
│   └── app.routes.ts    Elenco delle rotte
├── environments/        URL del backend per sviluppo e produzione
├── styles/              Variabili e stili di base SCSS
└── styles.scss          Punto di ingresso degli stili globali
public/                  File statici (immagini, favicon)
```

## Dove metto il mio codice?

| Devo aggiungere... | Va in... |
| --- | --- |
| Una nuova pagina | `features/nome-pagina/`, più una rotta in `app.routes.ts` |
| Un componente usato da una sola pagina | Dentro la cartella di quella feature |
| Un componente usato da più pagine (bottone, card) | `shared/components/` |
| Un servizio che chiama Strapi | `core/services/` |
| Il tipo di un dato di Strapi | `core/models/` |
| Un colore o una spaziatura | `src/styles/_variables.scss` |

Regole da rispettare:

- Una feature non importa mai da un'altra feature. Se serve a entrambe, il codice va spostato in `shared` o `core`.
- `shared` non importa da `features`.

## Generare i file con la CLI

```
npx ng generate component features/volontari
npx ng generate component shared/components/card
npx ng generate service core/services/volontari
```

## Alias per gli import

Al posto dei percorsi relativi lunghi (`../../../core/...`) usa gli alias:

| Alias | Cartella |
| --- | --- |
| `@core/*` | `src/app/core/*` |
| `@shared/*` | `src/app/shared/*` |
| `@features/*` | `src/app/features/*` |
| `@layout/*` | `src/app/layout/*` |
| `@env/*` | `src/environments/*` |

```ts
import { Api } from '@core/services/api';
import { environment } from '@env/environment';
```

## Chiamare Strapi

Il servizio `Api` aggiunge da solo l'URL del backend. Esempio con un content type `volontari`:

```ts
import { Api } from '@core/services/api';
import { StrapiDocument, StrapiResponse } from '@core/models/strapi';

interface Volontario extends StrapiDocument {
  nome: string;
}

private readonly api = inject(Api);

volontari$ = this.api.get<StrapiResponse<Volontario[]>>('volontari');
```

Perché la chiamata funzioni, in Strapi il content type deve avere il permesso `find` abilitato per il ruolo Public (Settings → Users & Permissions → Roles).

L'URL del backend si cambia in `src/environments/`:

- `environment.development.ts` è usato da `npm start`
- `environment.ts` è usato da `npm run build`

## Stili

Nei file `.scss` dei componenti le variabili si importano così:

```scss
@use 'variables' as *;

.titolo {
  color: $color-primary;
}
```

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm start` | Avvia il server di sviluppo su http://localhost:4200 |
| `npm run build` | Compila l'app per la produzione in `dist/` |
| `npm test` | Lancia i test con Vitest |
