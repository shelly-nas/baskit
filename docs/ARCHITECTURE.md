# Architecture

Module map of Baskit (app, server, deployment). `CLAUDE.md` holds the rules and commands; this file is read on demand.
Update the section of a module when you add, remove or rename it, or when its responsibility changes.

## Web app (`client/`)

React 18 + TypeScript + Vite, plain CSS.

- `src/main.tsx` mounts `App.tsx`: router, `AuthProvider`, `ToastProvider`. Signed out it shows
  `pages/SignIn.tsx`; signed in `StoresProvider`, `ListsProvider` and `FavoritesProvider` around the
  `shell/Shell.tsx` frame with the lazy pages `Lists` (the start screen; unknown paths go there), `ListDetail`
  (`/lists/:id`), `Offers`, `Favorites`, `Profile`, `Admin` (`/admin`, "Users and usage", for admins). The old
  `/offers/compare?q=` goes to `/offers?q=`.
- `shell/Shell.tsx`: the Liquid Glass frame: at the top right small glass buttons for search (turns
  into a search field across the top, `/offers?q=`) and the profile (initials); at the bottom a
  floating tab bar Lists / Favorites / Products (`/offers`; spring selection pill). On Products, and on a search
  in Favorites, a Filters button sits at the top too, with the number of filters on (`offers/productFilters.tsx`). News is told in the app, as red
  counters on the tabs: on Favorites the favorites on offer (`useFavoriteDeals`), on Lists the lists shared
  with you that you have not opened yet (`is_new`) and shared lists where someone else added items since you
  last looked (`added_by_name`, a red dot on the card; checking off is no news), on Offers your stores (My
  store, else every shown store) whose newest offer (`lastUpdated` of the scraper) came in after you last
  opened Offers (`/api/news`; Offers then says where, with a button per store).
  From 900px wide the tab bar moves to the top center, in one row with search and the profile.
- `components/Tour.tsx`: "How Baskit works", a walkthrough: it dims the app, lights up one control at a time
  (`data-tour` attributes; a step goes to its page first) and explains it in a card with Next, Back and Skip; a
  step about something a new user does not have yet shows a small picture of it. A new account (`tour_done`
  false, `PATCH /api/auth/me {tourDone}`) gets it once; the profile's Help section starts it again. The same
  provider shows "What's new" once per device (`baskit.notes.seen`) after an update to a release marked `tour` in
  `lib/releaseNotes.ts` (the notes per release, written by hand), with "Show me around". The profile's App
  section folds the notes of the running version (`lib/appVersion.ts`, from `/api/health`).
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
- Your stores: `offers/StoresContext.tsx` keeps per store how often the user shops there (`/api/stores`):
  `usual` ("My store"), `sometimes` (the default) or `never`. It counts in the whole app: `shown` (every store
  but the Never ones, `[]` when none is hidden) is the store filter of the offers, the search, the list hints,
  the name suggestions and the favorites on offer; `usual` marks "Your store" and puts those first.
  `components/StoreSettings.tsx` sets them in the profile; at least one store stays shown.
  Until the stores and levels are in (`ready`), nothing store-dependent is looked up, so a Never store
  never flashes.
- Push notifications are paused (in-app counters first): the profile no longer shows them and the server
  does not send. `lib/push.ts` still ends a subscription on sign-out; `public/sw.js` still handles `push`.
- `pages/Lists.tsx`: the lists in the user's own order (`SortableLists`: hold a card `HOLD_MS`, then drag;
  Alt+Up/Down from the keyboard), saved with `orderLists` (`PUT /api/lists/order`, waits offline like other
  changes). Lists the user never placed (new or just shared) come first, newest first; changes never move a list.
- `pages/ListDetail.tsx`: a list: open items grouped by shop section (`lib/storeLayout.ts`, FR-006: Baskit's 18
  categories in shop order, the same keys as the scraper's `baskitCategory`; an item added from a product keeps
  that key, other items are matched by words; or as
  added, choice under `baskit.lists.sort_by_layout`), check off with Undo (toast
  action), swipe left to delete (`components/SwipeRow.tsx`, shared with Favorites), suggestions as plain names: the item history (`/api/items/suggestions`) and names from the
  catalog (`useNameSuggestions` in `offers/ProductSuggestions.tsx`: "Chocomel Vol", with its shop section,
  never one product at one store), a star at the top (red count: favorites on offer not on the list yet) that opens the favorites on
  offer in a sheet (+ puts one on the list, a check shows it is on it and takes it off again), an item sheet (name, quantity, favorite,
  remove), a share sheet and the options menu (`components/Menu.tsx`). An open item that no store sells
  (`useUnknownItems`, the scraper's name check, answered by the list's lookup) gets a dotted underline; its sheet offers "Change to <name>".
  A typed item whose words give no shop section ("Other") gets the category the catalog gives its name
  (`useItemCategories`, the `category` of the scraper's name check), saved on the item once.
  Opening a list shared with you marks it seen (`POST /api/lists/:id/seen`).
- `offers/`: the supermarket-scraper public API under `/api/discounts` (`api.ts`, its own `fetch`, so the
  Baskit token never goes there): search (`scope=all` with "On offer" off), supermarkets, Baskit's categories (`baskit-categories`, filter
  `baskitCategory`; a card shows Baskit's category name, else the supermarket's).
  `OfferCard.tsx` (compact: the deal without the text after `|`, `format.ts`), `OfferSheet.tsx`
  (details, add to a list or a new one, "Favorite this product" or "Favorite by name" (the searched word, else the
  name without size and store brand), "View at <store>" when the scraper knows the product page, "Compare similar
  products", to the search), `itemDeals.ts` (per open list item the offers for its name at the shown stores, cheapest per unit first,
  and the name check, for the whole list in one `POST lookup` (falls back to a `search` and `check-name` per name when it fails),
  kept 30 min: the "On offer" tag on the row opens a sheet where "Pick" notes an offer behind the item without
  replacing it, the tag then shows "@ store"; "Unpick" takes it off), `types.ts` `byUnitPrice` and `compareText` (a product name without pack size and store brand),
  `favoriteDeals.ts` (per favorite the matches on offer, best first, kept 30 min, FR-010: a favorite by
  name searches every shown store by that name, all names in one `POST lookup` (else a `search` each); a product favorite reads its
  product and the same product at the other stores (`getProductEverywhere`: `/products/:id` with `sameProduct`), at the shown stores, cheapest
  first; one answer shared by the screens that ask at the same time; on the Products tab, as the tab counter and in the Favorites rows:
  "On offer", a tap shows the supermarkets), `ProductSuggestions.tsx` (products from the whole catalog, on offer or at
  their regular price, for the plain-name suggestions of a list). `pages/Favorites.tsx`: its own search field (`/favorites?q=`,
  searched while typing, the clear button in the field) answers with the same `CompareResults` as Products, a tap opens
  `OfferSheet` to favorite the product, and "Favorite <word> by name" sits above the results; without a search the
  favorites, in two sections "By name" and "This product" once there are both kinds (which stores count is Your
  stores in the profile, for both). A favorite row is a `SwipeRow`: left to remove (with Undo), right to rename. `pages/Offers.tsx` (the Products tab): without a search the week's offers
  at the shown stores (no store filter: that is Your stores), more results loaded on scroll (IntersectionObserver; the Load more button stays as fallback), "Your favorites on offer"; a search (`?q=`)
  answers with `offers/CompareResults.tsx`: every matching product, offers and regular prices, cheapest per
  kg, litre or piece first (`sort=unitPrice`), per unit. `offers/productFilters.tsx` keeps the filters in the
  address (browsing `all`, `cat`, `sort`; searching `offers`, `size`; `filters=1` opens the Filters panel with
  Clear filters and Done),
  "Best value", "A regular price is cheaper" on an offer that a regular price beats; unknown pack sizes last.
  A picked offer keeps a snapshot (`offer`) on the item.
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
(favorites per user in `favorites`: by name (one per name in any case) or for one product (`product`: the scraper
product id and the store it was picked at, one per product; the app follows it at every store via `sameProduct`)), a repeated create by id returns it,
`rename` (`PATCH /api/favorites/:id`, one name per favorite by name), delete of a missing one is fine), `itemManager` (item history per user in `item_history`, recorded in the
same transaction as `listManager.addItem`; suggestions: starts-with first, then most added, then
most recent), `userManager` incl. account lockout after 10 failed sign-ins for 15 minutes
and `deleteMe`, `listManager` with owner/editor access checks),
`notificationManager` (per user `notification_settings`: chosen store keys, the switches `favorites` and
`new_offers`; devices in `push_subscriptions`, a device moves to whoever signs in on it)),
`newsManager` (`user_news.offers_seen_at`: when the user last opened Offers),
`storeManager` (per user `store_preferences`: `usual` or `never` per store key, `sometimes` when left out),
`src/notifications/` (push notifications, paused: `index.ts` does not start the notifier; `scraper.ts` reads the supermarket-scraper public API at
`SCRAPER_API_URL`; `digest.ts` collects what is new for a user at their stores (favorites by name by a
search, product favorites by their product and its `sameProduct`, stores whose newest offer is newer) minus `notified_offers`,
and writes one message; `notifier.ts` runs every 30 minutes from `NOTIFY_HOUR` (default 8, server `TZ`),
at most one notification per user per day, Web Push with `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, off
without them; a device the push service no longer knows is forgotten),
`src/routes/` (`/api/auth`, `/api/lists` (also `PUT /order`: the caller's order in `list_positions`, per user; `POST /:id/seen`; a list shared with you is `is_new` until
then; `added_by_name` while someone else added an item, or put one back that was checked off over a minute
ago, after your last `seen` in `list_seen`), `/api/items`, `/api/favorites`, `/api/stores`, `/api/news` (`GET`, `POST /offers-seen`), `/api/notifications` (settings, `devices`, `test`),
`/api/admin`). Lists JSON is snake_case, the same shape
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
