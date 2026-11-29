import { Suspense, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Icon, type IconName } from "../components/Icon";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/offers", label: "Offers", icon: "tag" },
  { to: "/lists", label: "Lists", icon: "list" },
  { to: "/profile", label: "Profile", icon: "person" },
];

/**
 * The app frame: the page, with a floating Liquid Glass dock at the bottom.
 * The dock holds the tab bar and, beside it, a round search button. Tapping
 * that button turns it into a search field across the dock, and the tab bar
 * shrinks to the icon of the current tab; tapping that icon (or Escape)
 * brings the tabs back. Scrolling down makes the dock compact.
 */
export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const compact = useCompactOnScroll();
  const input = useRef<HTMLInputElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);

  const active = Math.max(
    0,
    TABS.findIndex((tab) => location.pathname.startsWith(tab.to)),
  );
  const current = TABS[active];

  // The selection pill moves with a spring; it stretches while it travels,
  // like a drop of liquid.
  const previous = useRef(active);
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    indicator.current?.animate?.(
      [{ scale: "1 1" }, { scale: "1.25 0.88", offset: 0.4 }, { scale: "1 1" }],
      { duration: 420, easing: "ease-out" },
    );
  }, [active]);

  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);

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
    <div className="app">
      <main className="page">
        <Suspense fallback={<div className="page-skeleton skel" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>

      <div
        className={`dock${searching ? " is-searching" : ""}${compact ? " is-compact" : ""}`}
        onKeyDown={(event) => event.key === "Escape" && closeSearch()}
      >
        {searching ? (
          <button type="button" className="glass dock-collapsed" aria-label="Close search" onClick={closeSearch}>
            <Icon name={current.icon} />
          </button>
        ) : (
          <nav className="glass tabbar" aria-label="Main" style={{ "--active": active } as CSSProperties}>
            <span ref={indicator} className="tabbar-indicator" aria-hidden="true" />
            {TABS.map((tab) => (
              <NavLink key={tab.to} to={tab.to} className="tabbar-item">
                <Icon name={tab.icon} />
                <span className="tabbar-label">{tab.label}</span>
              </NavLink>
            ))}
          </nav>
        )}

        {searching ? (
          <form className="glass dock-search" role="search" onSubmit={submit}>
            <Icon name="search" size={20} />
            <input
              ref={input}
              className="dock-search-input"
              type="search"
              enterKeyHint="search"
              aria-label="Search products"
              placeholder="Search products"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" className="dock-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
                <Icon name="close" size={16} />
              </button>
            )}
          </form>
        ) : (
          <button type="button" className="glass dock-search-button" aria-label="Search" onClick={() => setSearching(true)}>
            <Icon name="search" />
          </button>
        )}
      </div>
    </div>
  );
}

/** True after scrolling down, false again as soon as the user scrolls up. */
function useCompactOnScroll(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setCompact(y > last && y > 48);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return compact;
}
