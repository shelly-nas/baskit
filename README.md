# Baskit

Baskit is your smart shopping companion designed to help you save money on groceries.
It is a web app (React + TypeScript + Vite, `client/`) that can be added to the home screen and
works offline, in the Liquid Glass style.

## How it fits together

```
supermarkets --> supermarket-scraper (scrapers + Postgres + admin UI)
                        |
                        |  /api/public/v1   (read-only: offers, catalog, compare)
                        v
   Baskit web app           <-- /api -->  Baskit server (accounts, lists) --> Postgres
```

- **[supermarket-scraper](https://github.com/shelly-nas/supermarket-scraper)** owns all supermarket
  data: weekly offers and the full catalog at regular prices, with its own management UI.
- **Baskit server** (`server/`) owns accounts and synced, shared shopping lists.
- **Baskit app** (`client/`) talks to both. It never reads either database directly.

## Features

| Feature | Status |
| ------- | ------ |
| Search all current supermarket offers (text search, supermarket and category filters, sorting, paging); switch off "On offer" to also find products at their regular price | Working, live data |
| Offer details with regular price, savings, deal text and link to the supermarket | Working, live data |
| Shopping lists: create, rename, delete; add, check off and remove items; quantities | Working |
| Add an offer or product from search to a list (keeps supermarket, price and, for an offer, its end date) | Working |
| Compare what a list costs at each supermarket (offers and regular catalog prices) | Working, live data |
| Accounts: the app starts on sign-in; register, sign in, change name and password, delete account | Working |
| Stay signed in on a device (token valid for a year, account checked on every request) | Working |
| Account lockout for 15 minutes after 10 failed sign-ins | Working |
| Lists synced to the account | Working |
| Share a list with other accounts by email; members edit, the owner manages sharing | Working |
| Shared lists stay current: refreshed every 10 seconds while the app is open, and when you come back to it | Working |
| Offline: open lists stay usable without a connection; changes are kept on the device and sent when back online | Working |
| Suggestions while adding an item or a favorite: items you added before (also after removing them) and matching products from all supermarkets, on offer or at their regular price | Working |
| Favorites: items you buy often, put on a list with one tap; manage them on the Favorites tab. A typed name matches every store, a picked product only that product at its store | Working |
| Favorites on offer: the Offers tab shows "Your favorites on offer" first | Working, live data |
| Push notifications, set in the profile: pick your supermarkets and drugstores, then hear when a favorite is newly on offer there and/or when they have new offers; at most one a day (needs the VAPID keys; on iPhone only from the Home Screen) | Working |
| In the shop: open items grouped in the order of the shop (vegetables first, household last; or as added), undo a check-off | Working |
| Admin: usage numbers, make admin, disable accounts | Working |

## Project structure

```
client/              Baskit web app: React + TypeScript + Vite, plain CSS
  src/               App, shell (Liquid Glass frame), pages, auth, lists, offers, lib, components
  public/            icons, web-app manifest
  deploy/            nginx config of the web image
server/              Baskit server: Express + TypeScript + Postgres
  src/               routes, managers (SQL), middleware (auth, errors, rate limit)
  migrations/        NNN_*.sql schema changes, applied on startup
database/            init.sql (first schema) and the database image
docs/                functional design, business case, architecture
  features/          detailed specs per functional requirement (FR-001 to FR-005)
e2e/                 Gherkin scenarios (features/) and their Playwright steps (steps/)
```

## Running locally

1. Start the supermarket-scraper stack (API on `http://localhost:3001`):

   ```bash
   cd ../supermarket-scraper && docker compose up --build -d
   ```

2. Start the Baskit server and database:

   ```bash
   cp .env.example .env    # set ADMIN_EMAILS to your email to become admin
   docker compose up --build -d db server   # a fresh volume gets the demo accounts (password baskit-demo)
   ```

3. Run the app against both (http://localhost:5173; Vite proxies `/api` to the server on :3002 and
   `/api/discounts` to the supermarket-scraper on :3001, override with `BASKIT_API` and `DISCOUNT_API`):

   ```bash
   cd client && npm ci && npm run dev
   ```

   Or run everything including the web build behind nginx: `docker compose up --build -d`
   (http://localhost:8080).

### Tests

```bash
cd client && npm ci && npm test       # Vitest with coverage, at least 80%

cd server && npm ci
DB_HOST=localhost DB_PORT=5434 DB_NAME=baskit DB_USER=baskit DB_PASSWORD=baskit npm test
```

The server tests reset the database they run against; use a test database.

### Scenarios (E2E and UAT)

The functional scenarios live in `e2e/features/*.feature`, written in Gherkin (Given / When /
Then) so they read as plain English, one file per feature and tagged with its requirement
(`@FR-001` ...). [playwright-bdd](https://vitalets.github.io/playwright-bdd/) turns them into
Playwright tests; the step implementations are in `e2e/steps/`. They drive the real web app in
Chromium against a running Baskit with the demo data, by default the local docker compose:

```bash
cd e2e && npm ci && npx playwright install chromium
npm test                                   # against http://localhost:8080 (docker compose)
BASE_URL=http://... npm test               # against another Baskit
```

Set `AUTH_RATE_LIMIT=1000` and `ADMIN_EMAILS=admin@baskit.demo` for the stack you run them against:
the scenarios sign in more often than the default allows, and one of them is the admin. Offers come
from a local supermarket-scraper with its demo offers and catalog (`database/demo/` there, started
with `SCHEDULER_ENABLED=false`).

The CI job `E2E scenarios` (`.github/workflows/ci.yml`) does all of this on every push: it starts
the supermarket-scraper with its demo offers and catalog and Baskit with its demo data on GitHub's runner, runs
the scenarios in the Playwright container and attaches the reports as the artifact `e2e-reports`.

Every run writes a readable report of the scenarios to `e2e/reports/scenarios.html` (and the
Playwright report with traces of failures to `e2e/reports/playwright`). Each scenario creates its
own accounts (`e2e-...@baskit.test`), so it can run any number of times on the same database.
The steps find buttons and fields by their role and label, so a button without a label (an icon
without `aria-label`) cannot be tested. `BDD_TAGS=@FR-003 npm test` runs a part.

## Docker and deployment

`client/Dockerfile` builds the web app with Vite and serves it with nginx. nginx proxies
`/api/discounts/*` to `${DISCOUNT_API_UPSTREAM}/api/public/v1/*` and `/api/*` to
`${BASKIT_API_UPSTREAM}/api/*`, so the web build uses relative API URLs and needs no CORS.

| Variable | Where | Description |
| -------- | ----- | ----------- |
| `DISCOUNT_API_UPSTREAM`, `BASKIT_API_UPSTREAM` | web container | Where nginx forwards |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | db, server | Database |
| `JWT_SECRET` | server | Signs sign-in tokens; required (32+ characters) in production |
| `ADMIN_EMAILS` | server | Comma separated; these accounts get the admin role |
| `TOKEN_TTL` | server | How long a sign-in lasts, default `365d` |
| `AUTH_RATE_LIMIT` | server | Sign-in and register attempts per IP per 15 minutes, default `20` |

### CI and deployment

- `.github/workflows/ci.yml`: the shared shelly-nas Node + Postgres CI for `client/` (typecheck,
  Vitest with at least 80% coverage) and `server/` (typecheck, `database/init.sql`, migrations twice,
  server tests).
- Demo data (`database/seed-demo.sql`) is only loaded by the local `docker-compose.yml`. Demo
  accounts: `admin@baskit.demo` (admin), `anna@baskit.demo`, `bram@baskit.demo` (shares a list with
  Anna), `cees@baskit.demo` (disabled); password `baskit-demo`. Production never gets demo data:
  the database image only contains `init.sql`, and its data directory is persistent.
- `.github/workflows/deploy.yml` runs on every push to `main`: builds `baskit-web`, `baskit-server`
  and `baskit-db` on the NAS runner (tagged with the commit and `latest`), pushes them and redeploys
  `docker-compose.prod.yml` into `/volume1/docker/baskit`, pinned to the commit. Every deploy is a
  release (`vX.Y.Z` from the Conventional Commits since the last tag, the shelly-fundamentals
  `release-deploy` standard), shown at the foot of the profile. The first release is
  *Actions → Baskit Build & Deploy → Run workflow* with version `1.0.0`; until then the app shows
  the commit.

Required repository settings (Settings, Secrets and variables, Actions):

| Name | Kind | Value |
| ---- | ---- | ----- |
| `REGISTRY_URL`, `REGISTRY_USERNAME` | variables | NAS registry |
| `REGISTRY_PASSWORD` | secret | registry password |
| `DB_PASSWORD` | secret | Baskit database password |
| `JWT_TOKEN` | secret | 32+ random characters; passed to the server as `JWT_SECRET` |
| `ADMIN_EMAILS` | variable | admin account emails |
| `AUTH_RATE_LIMIT` | variable | optional, sign-in attempts per IP per 15 minutes in production (default 20) |
| `DB_NAME`, `DB_USER`, `TZ` | variables, optional | default `baskit`, `baskit`, `Europe/Amsterdam` |

On the NAS, `/volume1/docker/baskit/data/postgres` must exist and be owned by uid 70. The
supermarket-scraper API must be deployed with its `shelly-network` change, otherwise nginx cannot
resolve `supermarket-scraper-api`.

## Credits

The logo (`client/public/favicon.*`, `client/public/icons/`, `client/public/logo.png`) uses the tag shape of
[Font Awesome Free](https://fontawesome.com/license/free), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
