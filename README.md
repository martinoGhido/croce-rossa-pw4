# Project Work 4 - Gruppo 4 Croce

Web app per la Croce Rossa che gestisce la distribuzione di generi di prima necessità: un magazzino centrale (**Metro**) rifornisce una rete di **sedi** (empori solidali), dove gli operatori consegnano i pacchi ai **beneficiari**.

| Cartella | Cosa contiene | Indirizzo locale |
| --- | --- | --- |
| [gruppo-4-croce](gruppo-4-croce/README.md) | Backend: Strapi 5, TypeScript, SQLite | http://localhost:1337 (API su `/api`, pannello su `/admin`) |
| [frontend](frontend/README.md) | Frontend: Angular 22, SCSS | http://localhost:4200 |

## Indice

- [Il mio contributo](#il-mio-contributo)
- [Funzionalità](#funzionalità)
- [Ruoli](#ruoli)
- [Requisiti](#requisiti)
- [Primo avvio](#primo-avvio)
- [Account di prova](#account-di-prova)
- [Comandi](#comandi)
- [Architettura](#architettura)
- [API](#api)
- [Problemi comuni](#problemi-comuni)

## Il mio contributo

Progetto realizzato in un team di cinque persone. Io (Martino Ghidini) mi sono occupato della **logica e del funzionamento dei dati**, cioè del **backend in Strapi**:

- **Modello dei dati**: ho progettato i content type e le loro relazioni. Le **sedi** hanno le proprie **giacenze**; i **prodotti** sono divisi in **categorie**; i **carichi** di merce arrivano nel magazzino di Metro; le **richieste** delle sedi hanno uno **stato**. Ho collegato tutto agli operatori che svolgono le azioni.
- **Flusso della merce**: ho definito come i dati si muovono da un'entità all'altra. La merce viene caricata in Metro, una sede la richiede, la richiesta viene approvata e consegnata, la merce passa dalla giacenza di Metro a quella della sede e infine viene distribuita ai beneficiari allo sportello.
- **Ruoli**: ho impostato la struttura degli utenti per sede e il ruolo di **super admin**, la base su cui poggiano i permessi di ogni ruolo.

## Funzionalità

- **Sportello**: si cerca il beneficiario per codice, si vede se può ritirare e si registra il ritiro. Le giacenze della sede vengono scalate da sole.
- **Prodotti consigliati**: per ogni beneficiario l'app propone fino a 8 prodotti in base a età, nucleo familiare, minori, ritiri precedenti e giacenza, spiegando il perché di ogni proposta.
- **Controllo dei ritiri ravvicinati**: se un beneficiario ritira prima che sia passata la finestra della sede (30 giorni se non configurata), anche in un'altra sede, il ritiro viene registrato con una segnalazione.
- **Beneficiari**: iscrizione con codice anonimo `BEN-nnnn`, senza nome né documenti. Si salvano solo data di nascita, componenti del nucleo, numero di minori e sede.
- **Magazzino**: catalogo prodotti, carichi di merce in Metro e giacenze di ogni sede. Ognuno vede solo il magazzino della propria sede.
- **Richieste**: le sedi chiedono merce a Metro, che la approva o la rifiuta e ne segue l'avanzamento (`in attesa → approvata → in preparazione → consegnata`). Alla consegna la merce passa dalla giacenza di Metro a quella della sede.
- **Personale**: creazione e gestione degli account, secondo il ruolo di chi li crea.
- **Notifiche**: registro delle azioni importanti, filtrato per sede.
- **Dashboard**: andamento generale di tutte le sedi e apertura di nuove sedi (solo super admin).
- Interfaccia responsive per computer, tablet e telefono.

## Ruoli

| Ruolo | Cosa può fare |
| --- | --- |
| **Super admin** | Dashboard generale, apertura di nuove sedi, account amministratori, finestra di ritiro delle sedi |
| **Admin Croce Rossa** | Magazzino di Metro (prodotti e carichi), gestione delle richieste delle sedi, personale di Metro |
| **Admin sede** | Richieste e prenotazioni a Metro, personale della propria sede |
| **Intervistatore** | Iscrizione e gestione dei beneficiari, ritiri |
| **Operatore** | Ritiri allo sportello, consultazione del magazzino della propria sede |

I permessi sono definiti in un solo punto, [gruppo-4-croce/src/utils/permissions.ts](gruppo-4-croce/src/utils/permissions.ts), ed è il backend che li fa rispettare. Il frontend ha una copia della tabella in [frontend/src/app/core/models/permissions.ts](frontend/src/app/core/models/permissions.ts) solo per nascondere le pagine e i pulsanti che l'utente non può usare: se cambi un permesso, aggiorna entrambi i file.

## Requisiti

- **Node.js 22.22+ o 24.15+**: è il minimo richiesto dal frontend; il backend accetta dalla 20 alla 26. Conviene una LTS, 22 o 24.
- npm, incluso in Node.js
- Git

## Primo avvio

### 1. Clona la repository

```
git clone http://77.220.80.99/croce-rossa/project-work-4.git
cd project-work-4
```

### 2. Prepara il backend

```
cd gruppo-4-croce
npm install
```

Crea il file `.env` partendo da quello di esempio:

```
# Windows (PowerShell)
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

Poi sostituisci i segnaposto con chiavi tue. Questo comando ne genera una ogni volta che lo lanci:

```
node -e "console.log(require('crypto').randomBytes(16).toString('base64'))"
```

| Variabile | Valore |
| --- | --- |
| `APP_KEYS` | 4 chiavi diverse separate da virgola, senza spazi |
| `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `ENCRYPTION_KEY` | 1 chiave ciascuna |

`JWT_SECRET` firma anche i token di accesso degli operatori: senza questa chiave il login non funziona. Il file `.env` è personale ed è già escluso da Git.

### 3. Carica i dati di prova

Sempre dalla cartella `gruppo-4-croce`, con Strapi fermo:

```
npm run seed
```

Lo script porta ogni tabella ad almeno 20 record: sedi, prodotti, giacenze, beneficiari, ritiri, richieste, notifiche e account di intervistatori e operatori (su un database nuovo da `demo.operatore04` a `demo.operatore20`, password `test`).

> Gli account amministratore **non** vengono creati: devi crearne uno a mano, come spiegato in [Account di prova](#account-di-prova).

### 4. Avvia il backend

```
npm run develop
```

Il server parte su http://localhost:1337. Per gestire i dati dal pannello di Strapi apri http://localhost:1337/admin e registra il tuo utente admin locale.

### 5. Avvia il frontend

In un secondo terminale:

```
cd frontend
npm install
npm start
```

Apri http://localhost:4200 ed entra con il tuo account (vedi [Account di prova](#account-di-prova)).

## Account di prova

`npm run seed` crea solo account di intervistatori e operatori (su un database nuovo da `demo.operatore04` a `demo.operatore20`, password `test`; gli intervistatori sono quelli con numero dispari). Per il primo amministratore:

1. Apri http://localhost:1337/admin ed entra con il tuo utente admin di Strapi.
2. Vai in **Content Manager → Operator → Create new entry**.
3. Compila `username`, `email`, `password`, `name` e `surname`, scegli il ruolo `super-admin` e una sede.
4. Premi **Publish**: solo gli operatori pubblicati possono accedere.

Ora puoi entrare nell'app con quell'account e creare gli altri dalla pagina **Personale**.

Per vedere il magazzino di Metro e gestire le richieste serve almeno un **Admin Croce Rossa**: la sede di Metro è quella a cui è assegnato.

Sono tutti account per lo sviluppo locale: non vanno usati in produzione.

## Comandi

**Backend** (`gruppo-4-croce`)

| Comando | Cosa fa |
| --- | --- |
| `npm run develop` | Avvia Strapi in sviluppo, con riavvio automatico |
| `npm run seed` | Popola il database con dati di prova (Strapi deve essere fermo) |
| `npm run build` | Compila il pannello admin |
| `npm run start` | Avvia Strapi senza riavvio automatico (richiede `npm run build`) |

**Frontend** (`frontend`)

| Comando | Cosa fa |
| --- | --- |
| `npm start` | Server di sviluppo su http://localhost:4200 |
| `npm run build` | Compila l'app per la produzione in `dist/` |
| `npm test` | Lancia i test con Vitest |

Non usiamo Strapi Cloud: il comando `npm run deploy` non va lanciato.

## Architettura

```
Browser ──► Frontend Angular ──REST/JSON──► Backend Strapi ──► Database
            (localhost:4200)  Bearer token  (localhost:1337)   SQLite in sviluppo
                                                               PostgreSQL in produzione
```

```
project-work-4/
├── gruppo-4-croce/            Backend Strapi
│   ├── config/                Server, database, middleware
│   ├── scripts/seed.js        Dati di prova
│   └── src/
│       ├── api/               Un content type o un gruppo di endpoint per cartella
│       ├── middlewares/       operator-auth: verifica il token degli operatori
│       └── utils/             Permessi, notifiche, suggerimenti, gestione account
└── frontend/                  Frontend Angular
    └── src/app/
        ├── core/              Servizi, modelli, guardie di rotta
        ├── features/          Una cartella per pagina
        ├── layout/            Shell, sidebar, topbar
        └── shared/            Componenti e direttive riutilizzabili
```

Le pagine del frontend:

| Rotta | Pagina | Chi la vede |
| --- | --- | --- |
| `/home` | Sportello e riepilogo della sede | Tutti |
| `/beneficiari` | Elenco e dettaglio dei beneficiari | Tutti |
| `/magazzino` | Giacenze e catalogo | Tutti tranne gli intervistatori |
| `/ordinazioni` | Prenotazione di prodotti da Metro | Admin sede |
| `/richieste` | Richieste di merce | Amministratori |
| `/personale` | Account del personale | Amministratori |
| `/dashboard` | Andamento generale e nuove sedi | Super admin |
| `/notifiche`, `/impostazioni` | Notifiche, profilo, password | Tutti |

Per le convenzioni del frontend (dove mettere il codice, alias degli import, stili) leggi il [README del frontend](frontend/README.md).

## API

Le API sono su `http://localhost:1337/api` e rispondono in JSON. Si accede con:

```
POST /api/operators/login
{ "identifier": "operatore", "password": "test" }
```

La risposta contiene i dati dell'operatore e un `token`, valido 8 ore, da mandare in ogni altra chiamata:

```
Authorization: Bearer <token>
```

| Gruppo | Endpoint |
| --- | --- |
| Sportello | `GET /desk`, `GET /desk/beneficiaries`, `GET /desk/beneficiaries/:id/suggestions`, `POST /desk/pickups`, `PUT /desk/orders/:id/receive` |
| Beneficiari | `GET` / `POST /beneficiary-registry`, `GET` / `PUT` / `DELETE /beneficiary-registry/:id`, `PUT /beneficiary-registry/:id/verify` |
| Magazzino | `GET /warehouse`, `POST /warehouse/products`, `PUT` / `DELETE /warehouse/products/:id`, `POST /warehouse/products/:id/stock` |
| Richieste | `GET` / `POST /requests`, `PUT /requests/:id`, `GET` / `POST /shop-orders` |
| Personale | `GET` / `POST /staff`, `PUT` / `DELETE /staff/:id` |
| Impostazioni | `GET /settings`, `PUT /settings/profile`, `PUT /settings/password`, `PUT /settings/pickup-window`, `PUT /settings/operators/:id/password` |
| Notifiche | `GET /notifications`, `GET /notifications/count` |
| Dashboard | `GET /dashboard`, `GET /management/overview`, `POST /management/shops` |

In caso di errore le risposte sono `400` (dati non validi), `401` (sessione non valida o scaduta), `403` (azione non permessa al tuo ruolo) o `404` (risorsa non trovata), con un messaggio in italiano.

## Problemi comuni

| Problema | Soluzione |
| --- | --- |
| Il login risponde "Nome utente o password non validi" | Controlla che l'operatore sia stato pubblicato (**Publish**) nel pannello di Strapi, non solo salvato |
| Il frontend non mostra dati | Controlla che il backend sia avviato su http://localhost:1337 |
| Strapi non parte e segnala chiavi mancanti | Il file `.env` manca o ha ancora i segnaposto: rifai il [passaggio 2](#2-prepara-il-backend) |
| Dopo un `git pull` mancano campi o tabelle | Riavvia `npm run develop`: Strapi aggiorna il database da solo |
| La sessione scade | Il token dura 8 ore: rientra dalla pagina di login |

## Cosa resta sul tuo computer

Il codice e la struttura dei dati sono condivisi tramite Git. Restano invece solo in locale il file `.env`, il database (`gruppo-4-croce/.tmp/data.db`), i file caricati dal pannello (`public/uploads`), `node_modules` e le cartelle di build. I dati inseriti da un compagno quindi non arrivano agli altri: ognuno ha il proprio database.
