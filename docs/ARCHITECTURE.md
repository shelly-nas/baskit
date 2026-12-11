# Architecture

Module map of Baskit (app, server, deployment). `CLAUDE.md` holds the rules and commands; this file is read on demand.
Update the section of a module when you add, remove or rename it, or when its responsibility changes.

## Web app (`client/`)

React 18 + TypeScript + Vite, plain CSS.

- `src/main.tsx` mounts `App.tsx`: router, `AuthProvider`, `ToastProvider`. Signed out it shows
  `pages/SignIn.tsx`; signed in `ListsProvider` and `FavoritesProvider` around the `shell/Shell.tsx`
  frame with the lazy pages `Offers`, `Lists`, `ListDetail` (`/lists/:id`), `Compare`
  (`/lists/:id/compare`), `Favorites`, `Profile`, `Admin` (`/admin`, "Users and usage", for admins).
- `shell/Shell.tsx`: the Liquid Glass frame: at the top right small glass buttons for search (turns
  into a search field across the top, `/offers?q=`) and the profile (initials); at the bottom a
  floating tab bar Offers / Lists / Favorites (spring selection pill; a red
  counter on Favorites with the number of favorites on offer, `useFavoriteDeals`).
  From 900px wide the tab bar moves to the top center, in one row with search and the profile.
- `auth/AuthContext.tsx`: sign in, register, restore (`GET /api/auth/me`; without a connection the
  kept user), profile changes, delete. Token and user in `localStorage`
  (`baskit.auth.token`, `baskit.auth.user`, via `lib/storage.ts`), so a user stays signed in.
- `lists/ListsContext.tsx`: the lists (`GET /api/lists`), fetched again every 10 s while the app is in
  view, on coming back and when the connection returns (FR-003); changes show at once and are sent with
  client-made ids (`lib/uuid.ts`, works on plain http); a refused change reloads the lists. Adding a
  checked-off item's name puts it back. Offline (FR-007): a copy of the lists per account in
  `localStorage` (`baskit.lists.copy.<user>`), and changes that cannot reach the server wait in order in
  `baskit.lists.outbox.<user>` and are sent first on the next refresh; both are removed on sign-out. The
  shell shows "Offline: ... N changes waiting." There is no service worker: browsers only allow one on
  https, and the NAS serves http (shelly-fundamentals `web-app`).
- Web app on the home screen (shelly-fundamentals `web-app`): `public/manifest.webmanifest` and the
  `<head>` of `index.html`; `lib/newBuild.ts` checks on return to the foreground and every 15 minutes whether
  `index.html` loads another entry script; `components/UpdatePrompt.tsx` shares that one watch (`useNewBuild`)
  and asks "A new version is available · Update", dismissable per build (`baskit.update.dismissed`). The App
  section of the profile (`AppVersion`) always shows the version from `/api/health` (`APP_VERSION`: the
  release, or the short commit before the first release), with Update when a newer build is out and Reload otherwise. `reloadApp()` empties the
  browser caches only, so the sign-in in `localStorage` stays.
  `lists/FavoritesContext.tsx`: favorites (`/api/favorites`, FR-010, no limit). `lists/types.ts`: the shapes.
- Push notifications: `components/NotificationSettings.tsx` in the profile (this device on or off, a test,
  the favorite supermarkets and drugstores, the switches "Favorites on offer" and "New offers"),
  `lib/push.ts` (permission, subscription, `/api/notifications/devices`; sign-out ends the subscription),
  `public/sw.js` (the service worker: only `push` and `notificationclick`, no fetch handler).
- `pages/ListDetail.tsx`: a list: open items grouped by shop section (`lib/storeLayout.ts`, FR-006: Baskit's 18
  categories in shop order, the same keys as the scraper's `baskitCategory`; an item added from a product keeps
  that key, other items are matched by words; or as
  added, choice under `baskit.lists.sort_by_layout`), check off with Undo (toast
  action), suggestions from the item history (`/api/items/suggestions`) and matching products
  (`offers/ProductSuggestions.tsx`), the favorites as one-tap chips,
  an item sheet (quantity, favorite, remove), a share sheet and the options menu (`components/Menu.tsx`).
- `offers/`: the supermarket-scraper public API under `/api/discounts` (`api.ts`, its own `fetch`, so the
  Baskit token never goes there): search (`scope=all` with "On offer" off), supermarkets, Baskit's categories (`baskit-categories`, filter
  `baskitCategory`; a card shows Baskit's category name, else the supermarket's),
  compare. `OfferCard.tsx` (compact: the deal without the text after `|`, `format.ts`), `OfferSheet.tsx`
  (details, add to a list or a new one, favorite at this store only or under a name at any store, "Compare similar
  products"), `itemDeals.ts` (per open list item without an offer the offers for its name, cheapest per unit first,
  kept 30 min: the "On offer" tag on the row opens a sheet where "Pick" notes an offer behind the item without
  replacing it), `types.ts` `byUnitPrice` and `compareText` (a product name without pack size and store brand),
  `favoriteDeals.ts` (per favorite the matches on offer, best first, kept 30 min, FR-010: a favorite for
  any store searches every store by name, a product favorite only reads its product (`/products/:id`); on the Offers tab, as the tab counter and in the Favorites rows:
  "On offer", a tap shows the supermarkets), `ProductSuggestions.tsx` (products from the whole catalog, on offer or at
  their regular price, under the add field of a list and of Favorites). `pages/Offers.tsx`: filters, sort, load more, "Your favorites on offer";
  `pages/Compare.tsx`: a list priced per supermarket; `pages/ProductCompare.tsx` (`/offers/compare?q=`, from the
  card above search results and from `OfferSheet`): every matching product, offers and regular prices, cheapest per
  kg, litre or piece first (`sort=unitPrice`), per unit, with pack size and "On offer only" filters; unknown pack sizes last. Items added from an offer keep a snapshot (`offer`).
- `lib/api.ts`: `fetch` to relative `/api/...`, `ApiError` with the server's message; a refused token signs out.
- `lib/theme.ts`: light/dark (`theme-dark`/`theme-light` on `<html>`, set before the first paint by
  `index.html`), choice in `localStorage` `baskit.theme`, otherwise the system setting.
- Styles: `tokens.css` and `components.css` (shelly-nas design guidelines), `app.css` (Liquid Glass and screens).
- Tests: Vitest + Testing Library (`npm test`, at least 80% coverage), with fake servers in `src/test/api.ts`
  (fixed replies) and `src/test/backend.ts` (lists and favorites kept in memory, for whole flows).
- Image: `client/Dockerfile` (Vite build + nginx, see Deployment).

## Server (`server/`)

Express + TypeScript + pg, FinanceApp layout. `src/app.ts` (`createApp`), `src/index.ts` (runs
migrations, listens on `SERVER_PORT`), `src/config.ts` (`JWT_SECRET` required in production,
`ADMIN_EMAILS`, `TOKEN_TTL` default `365d`, `AUTH_RATE_LIMIT` sign-in attempts per IP per 15 minutes,
default 20), `src/context/` (`dbContext`, `migrations.runMigrations` for
`server/migrations/NNN_*.sql`), `src/middleware/` (`requireAuth` re-reads the user per request,
`requireAdmin`, `rateLimit` on password endpoints, `HttpError` + `errorHandler`),
`src/managers/` (SQL: `validation` (ids and text shared by the managers), `favoriteManager`
(favorites per user in `favorites`: for any store (one per name in any case) or for one product at one
store (`product`: scraper product id and store, one per product), a repeated create by id returns it,
delete of a missing one is fine), `itemManager` (item history per user in `item_history`, recorded in the
same transaction as `listManager.addItem`; suggestions: starts-with first, then most added, then
most recent), `userManager` incl. account lockout after 10 failed sign-ins for 15 minutes
and `deleteMe`, `listManager` with owner/editor access checks),
`notificationManager` (per user `notification_settings`: chosen store keys, the switches `favorites` and
`new_offers`; devices in `push_subscriptions`, a device moves to whoever signs in on it)),
`src/notifications/` (push notifications: `scraper.ts` reads the supermarket-scraper public API at
`SCRAPER_API_URL`; `digest.ts` collects what is new for a user at their stores (favorites for any store by
name search, product favorites by their product, stores whose newest offer is newer) minus `notified_offers`,
and writes one message; `notifier.ts` runs every 30 minutes from `NOTIFY_HOUR` (default 8, server `TZ`),
at most one notification per user per day, Web Push with `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, off
without them; a device the push service no longer knows is forgotten),
`src/routes/` (`/api/auth`, `/api/lists`, `/api/items`, `/api/favorites`, `/api/notifications` (settings,
`devices`, `test`), `/api/admin`). Lists JSON is snake_case, the same shape
the app stores on the device. Tests: `src/__tests__/*.test.ts` with `node --test` against a real
Postgres (`helpers.resetDatabase` applies `database/init.sql` + migrations and truncates).
`database/init.sql` is the first schema; every later change is a new migration file.

## Deployment

CI (`.github/workflows/ci.yml`): the shared `ci-node-postgres.yml` for `client/` (typecheck, Vitest
with at least 80% coverage) and `server/` (which also applies `database/seed-demo.sql` twice to check it
is idempotent). Demo data: `database/seed-demo.sql` (demo accounts, password `baskit-demo`; guarded
no-op when accounts exist), loaded only by the local `docker-compose.yml` and never in the db image, so
never in production. Deploy (`.github/workflows/deploy.yml`): every push to `main` builds `baskit-web`,
`baskit-server`, `baskit-db` (tagged with the commit) and deploys via `shelly-nas/shared-workflows`; every
deploy is a release `vX.Y.Z` from the Conventional Commits (`release-version.yml`), from 1.0.0 on.

`client/Dockerfile` (Vite build + nginx), `client/deploy/nginx.conf.template` (`/api/discounts/` to
`${DISCOUNT_API_UPSTREAM}/api/public/v1/`, resolved per request through Docker DNS so the web container
starts while the supermarket-scraper is down; `client/deploy/05-discount-upstream.envsh` swaps an
`/etc/hosts`-only host such as `host.docker.internal` for its IP; `/api/` to `${BASKIT_API_UPSTREAM}/api/`;
`index.html`, `manifest.webmanifest` and the service worker `sw.js` revalidated (`no-cache`), `/assets/` cached for a year),
`server/Dockerfile`, `database/Dockerfile`, `docker-compose.yml` (dev: db, server, web) and
`docker-compose.prod.yml` (NAS: db bind mount `./data/postgres`, `shelly-network`, Traefik host
`baskit.shelly-nas.nl`). Web and server join `shelly-network` (the server for the supermarket-scraper API),
so they reach each other and the database by container name: `server` and `db` can be another stack's
there. The VAPID key pair: repository variable `VAPID_PUBLIC_KEY` and secret `VAPID_PRIVATE_KEY`.

## E2E and UAT scenarios (`e2e/`)

Gherkin scenarios in `e2e/features/*.feature` (English, one file per feature, tagged `@FR-00x`), steps
in `e2e/steps/` (`fixtures.ts`: the `Baskit` page driver and a `World` per scenario; `account.steps.ts`,
`lists.steps.ts`), run by playwright-bdd 9.2.1 and Playwright 1.63.0 against `BASE_URL` (default `http://localhost:8080`, the local docker compose).
The steps find controls by role and label; `BDD_TAGS` runs a part. Scenarios create their own `e2e-*@baskit.test` accounts through the API. Reports:
`e2e/reports/scenarios.html` (readable) and `e2e/reports/playwright`. The CI job `e2e` runs them on every
push on GitHub's runner: the supermarket-scraper (checked out next to Baskit) with its demo offers, catalog and
`SCHEDULER_ENABLED=false`, Baskit from `docker-compose.yml` with `AUTH_RATE_LIMIT=1000` and
`ADMIN_EMAILS=admin@baskit.demo`, and Playwright 1.63.0 in its container on the host network; the reports
are the artifact `e2e-reports`.
