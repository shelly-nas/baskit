import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export type MenuItem = { label: string; onSelect(): void; danger?: boolean };

/** The lowest point a menu may reach: above the tab bar when that floats at the bottom. */
function roomBelow(): number {
  const tabbar = document.querySelector(".tabbar")?.getBoundingClientRect();
  const bottom = tabbar && tabbar.top > window.innerHeight / 2 ? tabbar.top : window.innerHeight;
  return bottom - 8;
}

/**
 * A "more" button that opens a short menu of actions. The menu is rendered in
 * `document.body` with a fixed position, so a card with `overflow: hidden` or a
 * glass layer cannot clip it. It opens upward when it would otherwise run
 * behind the tab bar or off the screen.
 */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden" });
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setUpward(false);
      setPlace({ visibility: "hidden" });
      return;
    }
    const position = () => {
      const button = root.current!.getBoundingClientRect();
      const height = popover.current!.getBoundingClientRect().height;
      const below = roomBelow();
      // Only upward when there is room above; otherwise it scrolls inside itself.
      const up = button.bottom + 8 + height > below && button.top - height - 8 > 0;
      const right = Math.max(8, document.documentElement.clientWidth - button.right);
      setUpward(up);
      setPlace(
        up
          ? { right, bottom: window.innerHeight - button.top + 8 }
          : { right, top: button.bottom + 8, maxHeight: Math.max(120, below - button.bottom - 8) },
      );
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !popover.current?.contains(target)) setOpen(false);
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
      {open &&
        createPortal(
          <div
            ref={popover}
            className={`menu-popover${upward ? " opens-up" : ""}`}
            role="menu"
            aria-label={label}
            style={place}
          >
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
          </div>,
          document.body,
        )}
    </div>
  );
}
