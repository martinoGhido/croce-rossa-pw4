# Gruppo 4 Croce

Backend del progetto, realizzato con [Strapi 5](https://docs.strapi.io) (Community Edition, self-hosted), TypeScript e database SQLite.

## Requisiti

- Node.js dalla versione 20 alla 26 (consigliata una LTS: 20, 22 o 24)
- npm (incluso in Node.js)
- Git

## Primo avvio

### 1. Clona la repository

```
git clone http://77.220.80.99/croce-rossa/project-work-4.git
cd project-work-4/gruppo-4-croce
```

Tutti i comandi seguenti vanno lanciati dalla cartella `gruppo-4-croce`.

### 2. Crea il tuo file `.env`

Copia il file di esempio:

```
# Windows (PowerShell)
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

Poi genera le tue chiavi. Questo comando ne stampa una ogni volta che lo lanci:

```
node -e "console.log(require('crypto').randomBytes(16).toString('base64'))"
```

Ti servono 9 chiavi in tutto. Apri `.env` e sostituisci i segnaposto:

| Variabile | Valore |
| --- | --- |
| `APP_KEYS` | 4 chiavi diverse separate da virgola, senza spazi |
| `API_TOKEN_SALT` | 1 chiave |
| `ADMIN_JWT_SECRET` | 1 chiave |
| `JWT_SECRET` | 1 chiave |
| `TRANSFER_TOKEN_SALT` | 1 chiave |
| `ENCRYPTION_KEY` | 1 chiave |

Le altre variabili (`HOST`, `PORT`, `DATABASE_*`) vanno bene così come sono.

Il file `.env` è personale e non va mai committato: è già escluso da `.gitignore`.

### 3. Installa le dipendenze

```
npm install
```

### 4. Avvia Strapi

```
npm run develop
```

Il server parte su http://localhost:1337 e si riavvia da solo quando modifichi i file del progetto. Per fermarlo premi `Ctrl+C`.

### 5. Crea il tuo utente admin locale

Apri http://localhost:1337/admin e compila il modulo di registrazione.

L'utente admin viene salvato nel tuo database locale (`.tmp/data.db`), che non è condiviso tramite Git: ognuno crea il proprio.

## Cosa viene condiviso e cosa no

| Condiviso tramite Git | Solo sul tuo computer |
| --- | --- |
| Codice e configurazione (`src`, `config`) | File `.env` con le tue chiavi |
| Struttura dei content type (`src/api`) | Database SQLite (`.tmp/data.db`): contenuti e utenti |
| | File caricati (`public/uploads`) |
| | `node_modules`, `dist`, `build` |

Quando un compagno aggiunge o modifica un content type, dopo il `git pull` ti basta riavviare `npm run develop`: Strapi aggiorna da solo le tabelle del tuo database. I contenuti inseriti dal pannello admin invece restano locali.

## Comandi utili

| Comando | Cosa fa |
| --- | --- |
| `npm run develop` | Avvia Strapi in sviluppo, con riavvio automatico |
| `npm run build` | Compila il pannello admin |
| `npm run start` | Avvia Strapi senza riavvio automatico (richiede `npm run build`) |
| `npm run strapi` | Mostra tutti i comandi della CLI di Strapi |

Non usiamo Strapi Cloud: il comando `npm run deploy` non va lanciato.
