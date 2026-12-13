# CLAUDE.md

Baskit: a shopping-list web app (`client/`, React + TypeScript + Vite, plain CSS) behind nginx, with
its own server (`server/`, Express + TypeScript + Postgres) for accounts, synced lists and sharing. Offers and prices come from
supermarket-scraper. Follows the shelly-nas standards (plugin `shelly-fundamentals`).

Module map of the app, the server and the deployment: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Read only the section you need.

## Rules

- **No emojis** in code, UI or responses. Use the line icons in `client/src/components/Icon.tsx` or text.
  UI copy is English.
- Styles: plain CSS reading the roles from `tokens.css` (shelly-nas design guidelines), the Liquid
  Glass material from `.glass` in `app.css`; light and dark mode both.
- **The app never reads a database directly.** Offers, catalog prices and price comparison come from the
  supermarket-scraper public API `/api/public/v1`; when data is missing, extend that API first (in
  `shelly-nas/supermarket-scraper`). Accounts and lists come from the Baskit server under `/api`.
- **Schema:** `database/init.sql` is the first schema; every later change is a new
  `server/migrations/NNN_*.sql`.
- **Scenarios:** when a feature changes, update or add its Gherkin scenario in `e2e/features/`. Give every
  icon-only button an `aria-label`: the scenarios find controls by their accessible label.
- **Release notes:** when a change is something users notice, add a line for the coming version to
  `client/src/lib/releaseNotes.ts` (a `feat` makes the next minor version); mark a release `tour: true` when it
  changes how Baskit works, and keep `components/Tour.tsx` in step with the app.
- **After adding, removing or renaming a module, or moving a responsibility**, update its section of
  `docs/ARCHITECTURE.md` (and `README.md` when it describes it). Change this file only when a rule or command changes.

## Reading code

- Locate first, then read narrowly: search with grep or glob (with line numbers), then read only the relevant
  range with an offset and limit. Read a whole file only when you are going to edit it or it is short.
- Do not re-read a file you already read in this session unless it changed since.

## Commands

```bash
cd client && npm ci && npm test        # React app: Vitest with coverage (80% minimum)
npm run dev                            # http://localhost:5173; /api to :3002, /api/discounts to :3001
npm run build                          # typecheck + Vite build to dist/
docker compose up --build -d          # db + server (:3002) + web (nginx :8080)

cd server && npm ci && npm run build
npm test                               # needs DB_* env of a test database (it is reset)

cd e2e && npm ci && npm test           # Gherkin scenarios against localhost:8080; BASE_URL=... for another Baskit
```

## Where things are

| Path | Role |
|---|---|
| `client/src/` | `App.tsx`, `shell/` (Liquid Glass frame), `pages/`, `auth/`, `lists/` (lists, favorites, offline), `offers/` (supermarket-scraper API), `lib/`, `components/`; tests beside the code, fakes in `test/` |
| `server/src/` | `routes/`, `managers/` (SQL), `middleware/`, `context/` (db, migrations) |
| `client/deploy/`, `docker-compose*.yml`, `.github/workflows/` | nginx, compose and CI/deploy |
| `e2e/` | Gherkin scenarios (`features/`) and their Playwright steps (`steps/`) |
