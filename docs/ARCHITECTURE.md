# Architecture

Module map of Baskit (app, server, deployment). `CLAUDE.md` holds the rules and commands; this file is read on demand.
Update the section of a module when you add, remove or rename it, or when its responsibility changes.

## React app (`client/`, being rebuilt)

The web app is being rebuilt in React 18 + TypeScript + Vite (plain CSS) to make it fast; acc runs it,
production keeps the Flutter app in `lib/` until the React app does everything (then `lib/` goes).
Features move over step by step; the E2E features not yet in it are tagged `@pending-rebuild`.

- `src/main.tsx` mounts `App.tsx`: router, `AuthProvider`, `ToastProvider`. Signed out it shows
  `pages/SignIn.tsx`; signed in `ListsProvider` and `FavoritesProvider` around the `shell/Shell.tsx`
  frame with the lazy pages `Offers`, `Lists`, `ListDetail` (`/lists/:id`), `Compare`
  (`/lists/:id/compare`), `Favorites`, `Profile`, `Admin` (`/admin`, "Users and usage", for admins).
- `shell/Shell.tsx`: the Liquid Glass frame: at the top right small glass buttons for search (turns
  into a search field across the top, `/offers?q=`) and the profile (initials); at the bottom a
  floating tab bar Offers / Lists / Favorites (spring selection pill, compact while scrolling down).
  From 900px wide the tab bar moves to the top center, in one row with search and the profile.
- `auth/AuthContext.tsx`: sign in, register, restore (`GET /api/auth/me`; without a connection the
  kept user), profile changes, delete. Token and user in `localStorage` under the Flutter app's keys
  (`flutter.baskit.auth.token`, JSON-encoded, via `lib/storage.ts`), so a signed-in user stays signed in.
- `lists/ListsContext.tsx`: the lists (`GET /api/lists`), fetched again every 10 s while the app is in
  view, on coming back and when the connection returns (FR-003); changes show at once and are sent with
  client-made ids (`lib/uuid.ts`, works on plain http); a refused change reloads the lists. Adding a
  checked-off item's name puts it back. Offline (FR-007): a copy of the lists per account in
  `localStorage` (`baskit.lists.copy.<user>`), and changes that cannot reach the server wait in order in
  `baskit.lists.outbox.<user>` and are sent first on the next refresh; both are removed on sign-out. The
  shell shows "Offline: ... N changes waiting." `public/sw.js` (registered in `main.tsx`, built app only)
  keeps the page and `/assets` so the app opens without a connection; it never touches `/api`.
  `lists/FavoritesContext.tsx`: favorites (`/api/favorites`, FR-010, no limit). `lists/types.ts`: the shapes.
- `pages/ListDetail.tsx`: a list: open items grouped by shop section (`lib/storeLayout.ts`, FR-006; or as
  added, choice under the Flutter app's key `baskit.lists.sort_by_layout`), check off with Undo (toast
  action), suggestions from the item history (`/api/items/suggestions`), the favorites as one-tap chips,
  an item sheet (quantity, favorite, remove), a share sheet and the options menu (`components/Menu.tsx`).
- `offers/`: the supermarket-scraper public API under `/api/discounts` (`api.ts`, its own `fetch`, so the
  Baskit token never goes there): search (`scope=all` with "On offer" off), supermarkets, categories,
  compare. `OfferCard.tsx` (compact: the deal without the text after `|`, `format.ts`), `OfferSheet.tsx`
  (details, add to a list or a new one, favorite), `favoriteDeals.ts` (per favorite the best match on
  offer, kept 30 min, FR-010). `pages/Offers.tsx`: filters, sort, load more, "Your favorites on offer";
  `pages/Compare.tsx`: a list priced per supermarket. Items added from an offer keep a snapshot (`offer`).
- `lib/api.ts`: `fetch` to relative `/api/...`, `ApiError` with the server's message; a refused token signs out.
- `lib/theme.ts`: light/dark (`theme-dark`/`theme-light` on `<html>`, set before the first paint by
  `index.html`), choice in `localStorage` `baskit.theme`, otherwise the system setting.
- Styles: `tokens.css` and `components.css` (shelly-nas design guidelines), `app.css` (Liquid Glass and screens).
- `public/flutter_service_worker.js` replaces a service worker the Flutter app may have left.
- Tests: Vitest + Testing Library (`npm test`, at least 80% coverage), with fake servers in `src/test/api.ts`
  (fixed replies) and `src/test/backend.ts` (lists and favorites kept in memory, for whole flows).
- Image: `client/Dockerfile` (Vite build + nginx, `client/deploy/nginx.conf.template`, same proxying as `deploy/`).

## App (`lib/`)

- Two backends, neither database is read by the app directly:
  - **supermarket-scraper** (`shelly-nas/supermarket-scraper`): offers, catalog prices and list price
    comparison through its read-only public API `/api/public/v1` (`/supermarkets`, `/categories`,
    `/search`, `/products/:id`, `POST /compare`). If data is missing, extend that API first.
  - **Baskit server** (`server/`): accounts, synced lists and sharing under `/api`.
- `lib/config/app_config.dart` - `DISCOUNT_API_URL` and `BASKIT_API_URL` dart-defines; relative by
  default (`/api/discounts`, `/api`), which nginx proxies.
- `lib/di/dependency_injection.dart` - `AppDependencies.create({store, baskitApi,
  offerRepository})` wires everything; tests pass an `InMemoryStore`, a `BaskitApiClient` over a
  `MockClient` (`test/support/fake_baskit_server.dart`) and `FakeOfferRepository`.
  `buildShoppingListService(dataSource)` builds the list service stack on any data source.
- `lib/database/` - `DiscountApiDataSource` (discount API; `OfferQuery.offersOnly` false asks `/search?scope=all`,
  which adds catalog products without `discount`: an `Offer` with `isOnOffer` false, its regular
  `price` and no `expireDate`), `BaskitApiClient` (Baskit server, bearer
  token, `onUnauthorized` when the server rejects it, `BaskitApiException` with a user-facing
  message), `RemoteShoppingListDataSource` (server lists + sharing), `OfflineShoppingListDataSource`
  (FR-007, wraps the remote source: keeps a copy of the lists on the device, applies changes made
  without a connection (status 0 or 5xx) to that copy and queues them in `baskit.lists.outbox.v1`;
  the queue is sent in order before the next fetch, a change the server refuses is dropped and
  reported through `onRejected`; `status` is a `SyncStatus` (offline, pending); `clear` on
  sign-out), `LocalShoppingListDataSource` (lists as JSON in a `KeyValueStore`: the device copy for
  the offline source, and a list backend without a server in tests), `AuthRepository` (sign-in,
  token and the last user JSON in `SharedPreferencesStore` / `InMemoryStore`, so `restore` works
  without a connection; delete account, admin calls), DTO parsing in `models/`.
- `lib/backend/` - domain models (`offer.dart`, `shopping_list.dart` incl. `ListItemOffer`,
  `ListPerson`, `isOwner`; `price_comparison.dart`; `user_account.dart`) and services
  (`OfferSearchService`, `ShoppingListService` + use cases, `PriceComparisonService`,
  `FavoriteDealsService` (FR-010): per favorite the best match on offer through the scraper search
  (sorted by discount), kept 30 minutes; a failed search means no deal for that favorite;
  `StoreLayout` (FR-006): the `StoreSection` of an item from its supermarket category, else from Dutch
  words in its name (longest match wins), and `group` for the order of a walk through the shop;
  `ItemSuggestionService`: while typing an item (with an "Only offers" switch, on by default), the
  user's history from `ItemSuggestionDataSource`
  (`GET /api/items/suggestions`; offline: names on the lists) plus up to 3 matching offers; items
  still open on the list are left out; failures give fewer suggestions, not an error).
- An account is required: there is no signed-out mode. The token stays on the device until sign-out
  or until the server rejects it, so users stay signed in between visits (FR-001).
- `FavoritesDataSource` (`/api/favorites`; keeps the last list on the device for offline use) and
  `FavoritesController` (loaded on sign-in and cleared on sign-out by `AuthController`; `deals` /
  `dealFor` from `FavoriteDealsService`, fetched in the background after load and add; failures
  go to the snack bar through `ShoppingListController.showMessage`).
- `lib/frontend/presentation/controllers/` - `ShoppingListController` (one instance for all tabs,
  server lists; `reset` on sign-out, also clears the device copy; `syncStatus` and
  `reportRejected` for offline changes; failures go to `messages`, shown as a snack bar by
  `MainScreen`; `refresh` fetches the lists in the background without loader or message and
  drops its answer when a change was saved meanwhile; `startAutoRefresh` / `stopAutoRefresh`
  run it every 10 seconds) and `AuthController` (`AuthStatus` restoring / signedOut / unreachable / signedIn;
  restore, sign in/up/out, delete account, `handleUnauthorized`; loads the lists on sign-in).
- Screens: `AuthGate` (home: loader while restoring, retry when unreachable, `SignInScreen`
  (sign in / create account) or `MainScreen` keyed by user), `SearchScreen` ("On offer" chip; `FavoriteDealsSection`
  "Your favorites on offer" above the results while not searching), `ListsScreen` ("Share" in a
  list's menu for the owner),
  `ListDetailScreen` (share sheet from the "Share list" button in the title bar or the list menu,
  owners only; leave, compare; open items grouped by `StoreLayout` unless
  `ShoppingListController.sortByLayout` is off (device preference `baskit.lists.sort_by_layout`);
  "Undo" after checking off; `FavoritesBar` with the favorites not open on
  the list as one-tap chips (each its own button for screen readers); "Add to / Remove from
  favorites" in the item sheet; `ItemSuggestionsPanel` under the add field, asked 250 ms after
  typing stops), `FavoritesScreen` (from the profile: add and remove favorites), `PriceComparisonScreen`, `ProfileScreen`
  (account, delete account), `AdminScreen` (admins only), tabbed in `MainScreen` (a floating glass `BottomNavigation` in Apple's Liquid Glass style; the body extends under it, so scrolling screens add `MediaQuery.paddingOf(context).bottom`) with an
  `IndexedStack`. `MainScreen` runs the auto refresh while the app is in the foreground (app
  lifecycle; stopped when hidden or paused, refreshed at once on resume); `ListsScreen` and
  `ListDetailScreen` also refresh on pull-down. `BaskitApp` (`main.dart`) shows the
  `OfflineBanner` (offline, or changes waiting) above every screen through `MaterialApp.builder`.
- List item IDs and list IDs are client generated UUIDs, also on the server.

### Server (`server/`)

Express + TypeScript + pg, FinanceApp layout. `src/app.ts` (`createApp`), `src/index.ts` (runs
migrations, listens on `SERVER_PORT`), `src/config.ts` (`JWT_SECRET` required in production,
`ADMIN_EMAILS`, `TOKEN_TTL` default `365d`, `AUTH_RATE_LIMIT` sign-in attempts per IP per 15 minutes,
default 20), `src/context/` (`dbContext`, `migrations.runMigrations` for
`server/migrations/NNN_*.sql`), `src/middleware/` (`requireAuth` re-reads the user per request,
`requireAdmin`, `rateLimit` on password endpoints, `HttpError` + `errorHandler`),
`src/managers/` (SQL: `validation` (ids and text shared by the managers), `favoriteManager`
(favorites per user in `favorites`: one per name in any case, a repeated create by id returns it,
delete of a missing one is fine), `itemManager` (item history per user in `item_history`, recorded in the
same transaction as `listManager.addItem`; suggestions: starts-with first, then most added, then
most recent), `userManager` incl. account lockout after 10 failed sign-ins for 15 minutes
and `deleteMe`, `listManager` with owner/editor access checks),
`src/routes/` (`/api/auth`, `/api/lists`, `/api/items`, `/api/favorites`, `/api/admin`). Lists JSON is snake_case, the same shape
the app stores on the device. Tests: `src/__tests__/*.test.ts` with `node --test` against a real
Postgres (`helpers.resetDatabase` applies `database/init.sql` + migrations and truncates).
`database/init.sql` is the first schema; every later change is a new migration file.

## Deployment

CI (`.github/workflows/ci.yml`): the React client (typecheck, Vitest with at least 80% coverage) in the shared CI, `flutter analyze` (must be clean, infos included) and `flutter test --coverage` (line coverage at least 80%, checked on `coverage/lcov.info`)
with Flutter 3.44.0 (same as the Dockerfile build image), and the shared `ci-node-postgres.yml` for
`server/` (which also applies `database/seed-demo.sql` twice to check it is idempotent). Acc
(`.github/workflows/acc.yml`, web image from `client/`): every pull request is deployed to `baskit-acc.shelly-nas.nl`
(`docker-compose.acc.yml`) with a fresh database: `init.sql` + `database/seed-demo.sql` (demo
accounts, password `baskit-demo`; guarded no-op when accounts exist; never in the db image, so never
in production). Deploy (`.github/workflows/deploy.yml`): every push to `main` builds `baskit-web`,
`baskit-server`, `baskit-db` and deploys via `shelly-nas/shared-workflows`. Commit messages follow
Conventional Commits.

`Dockerfile` (Flutter build + nginx), `deploy/nginx.conf.template` (`/api/discounts/` to
`${DISCOUNT_API_UPSTREAM}/api/public/v1/`, resolved per request through Docker DNS so the web container
starts while the supermarket-scraper is down; `deploy/05-discount-upstream.envsh` swaps an `/etc/hosts`-only
host such as `host.docker.internal` for its IP, `/api/` to `${BASKIT_API_UPSTREAM}/api/`),
`server/Dockerfile`, `database/Dockerfile`, `docker-compose.yml` (dev: db, server, web) and
`docker-compose.prod.yml` (NAS: db bind mount `./data/postgres`, `shelly-network`, Traefik host
`baskit.shelly-nas.nl`).

## E2E and UAT scenarios (`e2e/`)

Gherkin scenarios in `e2e/features/*.feature` (English, one file per feature, tagged `@FR-00x`), steps
in `e2e/steps/` (`fixtures.ts`: the `Baskit` page driver and a `World` per scenario; `account.steps.ts`,
`lists.steps.ts`), run by playwright-bdd 9.2.1 and Playwright 1.63.0 against `BASE_URL` (default acc).
The steps drive the React app and find controls by role and label. Features tagged
`@pending-rebuild` are skipped (`BDD_TAGS` overrides the filter) until the rebuild brings them over. Scenarios create their own `e2e-*@baskit.test` accounts through the API. Reports:
`e2e/reports/scenarios.html` (readable) and `e2e/reports/playwright`. The `acc.yml` job `e2e-acc`
runs them after every acc deploy in a Playwright container on `shelly-network`
(`http://baskit-acc-web`) and uploads the reports as artifact `e2e-reports`; acc sets
`AUTH_RATE_LIMIT` high for that run.
