import { Suspense, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Icon, type IconName } from "../components/Icon";
import { initialsOf } from "../lib/initials";
import { useFavorites } from "../lists/FavoritesContext";
import { useLists } from "../lists/ListsContext";
import { useFavoriteDeals } from "../offers/favoriteDeals";
import { activeFilters } from "../offers/productFilters";
import { useStores } from "../offers/StoresContext";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/lists", label: "Lists", icon: "list" },
  { to: "/favorites", label: "Favorites", icon: "star" },
  { to: "/offers", label: "Products", icon: "tag" },
];

/**
 * The app frame in Liquid Glass. At the top right small glass buttons: the
 * profile everywhere, New list on Lists, and search and Filters on Products, the only page
 * whose content it searches (lists have their own add field, Favorites its own search
 * field; a search there gets the Filters button too).
 * Search turns into a search field across the top;
 * Escape or the close button turns it back. At the bottom a floating tab bar
 * with a spring selection pill.
 */
export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState(params.get("q") ?? "");
  // How many favorites are on offer, as a counter on the Favorites tab.
  const onOffer = useFavoriteDeals(useFavorites().favorites).length;
  const scrolled = useScrolled();
  const input = useRef<HTMLInputElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);

  // A list, the profile and admin have their own buttons at the top (back, share, options).
  const ownTopBar = /^\/(lists\/.|profile|admin)/.test(location.pathname);
  // The profile and admin are a step aside from the tabs: a back button, no tab bar.
  const noTabBar = /^\/(profile|admin)/.test(location.pathname);
  const onOffers = location.pathname.startsWith("/offers");
  // Products keeps its filters in the address; the Filters button at the top counts them and opens the panel.
  // A search in Favorites is the same search, with the same filters.
  const withFilters = onOffers || (location.pathname === "/favorites" && !!params.get("q"));
  const filtersOn = withFilters ? activeFilters(params) : 0;
  // New list at the top of Lists, once there are lists (the empty state has its own button).
  const { lists } = useLists();
  const newList = location.pathname === "/lists" && (lists?.length ?? 0) > 0;
  // News in the app, as red counts on the tabs (there are no push notifications for now).
  const newShared = lists?.filter((l) => l.is_new).length ?? 0;
  const added = lists?.filter((l) => !l.is_new && l.added_by_name).length ?? 0;
  const { newOffers } = useStores();
  const news: Record<string, { count: number; text: string }> = {
    "/lists": {
      count: newShared + added,
      text: [
        newShared && (newShared === 1 ? "1 new list shared with you" : `${newShared} new lists shared with you`),
        added && (added === 1 ? "items added to 1 shared list" : `items added to ${added} shared lists`),
      ]
        .filter(Boolean)
        .join(", "),
    },
    "/offers": {
      count: newOffers.length,
      text: `New offers at ${newOffers.map((s) => s.name).join(", ")}`,
    },
    "/favorites": { count: onOffer, text: onOffer === 1 ? "1 favorite on offer" : `${onOffer} favorites on offer` },
  };
  // -1 on a page without a tab (the profile): no selection pill.
  const active = TABS.findIndex((tab) => location.pathname.startsWith(tab.to));

  // The selection pill moves with a spring; it stretches while it travels,
  // like a drop of liquid.
  const previous = useRef(active);
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    indicator.current?.animate?.([{ scale: "1 1" }, { scale: "1.25 0.88", offset: 0.4 }, { scale: "1 1" }], {
      duration: 420,
      easing: "ease-out",
    });
  }, [active]);

  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);

  // Leaving Offers (a tab, the profile) closes the search field.
  useEffect(() => {
    if (!onOffers) closeSearch();
  }, [onOffers]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/offers?q=${encodeURIComponent(q)}` : "/offers");
    input.current?.blur();
  }

  function closeSearch() {
    setSearching(false);
    setQuery("");
  }

  return (
    <div className={`app${searching ? " is-searching" : ""}${scrolled ? " is-scrolled" : ""}`}>
      <div className="scroll-edge" aria-hidden="true" />
      {!ownTopBar && (
        <div
          className={`topbar${searching ? " is-searching" : ""}`}
          onKeyDown={(event) => event.key === "Escape" && closeSearch()}
        >
          {searching ? (
            <>
              <form className="glass topbar-search" role="search" onSubmit={submit}>
                <Icon name="search" size={18} />
                <input
                  ref={input}
                  className="topbar-search-input"
                  type="search"
                  enterKeyHint="search"
                  aria-label="Search products"
                  placeholder="Search products"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="topbar-search-clear"
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                  >
                    <Icon name="close" size={16} />
                  </button>
                )}
              </form>
              <button type="button" className="glass topbar-button" aria-label="Close search" onClick={closeSearch}>
                <Icon name="close" size={20} />
              </button>
            </>
          ) : (
            <>
              {withFilters && (
                <button
                  type="button"
                  className="glass topbar-button topbar-filters"
                  aria-label={filtersOn ? `Filters, ${filtersOn} on` : "Filters"}
                  data-tour="filters"
                  onClick={() =>
                    setParams(
                      (current) => {
                        const next = new URLSearchParams(current);
                        next.set("filters", "1");
                        return next;
                      },
                      { replace: true },
                    )
                  }
                >
                  <Icon name="filter" size={20} />
                  {filtersOn > 0 && (
                    <span className="filter-count" aria-hidden="true">
                      {filtersOn}
                    </span>
                  )}
                </button>
              )}
              {onOffers && (
                <button
                  type="button"
                  className="glass topbar-button"
                  aria-label="Search"
                  data-tour="search"
                  onClick={() => setSearching(true)}
                >
                  <Icon name="search" size={20} />
                </button>
              )}
              {newList && (
                <button
                  type="button"
                  className="glass topbar-button"
                  aria-label="New list"
                  data-tour="new-list"
                  onClick={() => navigate("/lists?new=1")}
                >
                  <Icon name="plus" size={20} />
                </button>
              )}
              <ProfileButton />
            </>
          )}
        </div>
      )}

      <main className="page">
        <OfflineBanner />
        <Suspense fallback={<div className="page-skeleton skel" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>

      {!noTabBar && (
        <nav
          data-tour="tabs"
          className="glass tabbar"
          aria-label="Main"
          style={{ "--active": active } as CSSProperties}
        >
          {active >= 0 && <span ref={indicator} className="tabbar-indicator" aria-hidden="true" />}
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              data-tour={`tab-${tab.label.toLowerCase()}`}
              className="tabbar-item"
              aria-describedby={news[tab.to].count > 0 ? `news-${tab.label}` : undefined}
            >
              <span className="tabbar-icon">
                <Icon name={tab.icon} />
                {news[tab.to].count > 0 && <TabBadge count={news[tab.to].count} />}
              </span>
              <span className="tabbar-label">{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
      {TABS.map(
        (tab) =>
          news[tab.to].count > 0 && (
            <span key={tab.to} id={`news-${tab.label}`} className="sr-only">
              {news[tab.to].text}
            </span>
          ),
      )}
    </div>
  );
}

/** A red count on a tab: news in the app (there are no push notifications for now). */
function TabBadge({ count }: { count: number }) {
  return (
    <span className="tab-badge" aria-hidden="true">
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** The profile and settings, as the user's initials in a small glass circle. */
function ProfileButton() {
  const { user } = useAuth();
  const initials = initialsOf(user!.display_name);
  return (
    <NavLink to="/profile" className="glass topbar-button topbar-profile" aria-label="Profile">
      {initials || <Icon name="person" size={20} />}
    </NavLink>
  );
}

/** Shown while the server cannot be reached or changes still wait on the device (FR-007). */
function OfflineBanner() {
  const { offline, waiting } = useLists();
  if (!offline && waiting === 0) return null;
  const count = waiting === 0 ? "" : waiting === 1 ? " 1 change waiting." : ` ${waiting} changes waiting.`;
  return (
    <div className="alert alert-warning offline-banner" role="status">
      <Icon name="offline" size={20} />
      <span>Offline: changes are kept on this device and sent when you are back online.{count}</span>
    </div>
  );
}

/** True once the page has scrolled away from the top: shows the scroll edge. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolled;
}
