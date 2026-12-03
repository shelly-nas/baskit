import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

export type MenuItem = { label: string; onSelect(): void; danger?: boolean };

/** The lowest point a menu may reach: above the tab bar when that floats at the bottom. */
function roomBelow(): number {
  const tabbar = document.querySelector(".tabbar")?.getBoundingClientRect();
  const bottom = tabbar && tabbar.top > window.innerHeight / 2 ? tabbar.top : window.innerHeight;
  return bottom - 8;
}

/**
 * A "more" button that opens a short menu of actions. The menu opens upward
 * when it would otherwise run behind the tab bar or off the screen.
 */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return setUpward(false);
    const menu = popover.current!.getBoundingClientRect();
    const button = root.current!.getBoundingClientRect();
    // Only upward when there is room above; otherwise the page can scroll.
    setUpward(menu.bottom > roomBelow() && button.top - menu.height - 8 > 0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="menu-root" ref={root}>
      <button
        type="button"
        className="glass topbar-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" size={20} />
      </button>
      {open && (
        <div ref={popover} className={`menu-popover${upward ? " opens-up" : ""}`} role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu-row${item.danger ? " is-danger" : ""}`}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
