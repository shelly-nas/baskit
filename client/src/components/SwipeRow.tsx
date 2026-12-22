import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Icon } from "./Icon";

/** How far a row stays open to show its button, and from where a swipe acts at once. */
const SWIPE_OPEN = 88;
const SWIPE_ACT = 160;
/** As long as the slide-out and collapse in app.css (.item-swipe.is-leaving). */
const LEAVE_MS = 400;

/**
 * A row to swipe, the same on every screen: to the left to delete (a long
 * swipe deletes at once, a short one leaves the red button showing), and,
 * with `onEdit`, to the right to edit (a long swipe edits at once, a short
 * one leaves the Edit button showing). The click that ends a swipe is not a
 * tap; a tap on an open row closes it. With the keyboard, Tab reaches both
 * buttons: focus slides the row open to that side, leaving the row closes it.
 */
export function SwipeRow({
  label,
  deleteLabel,
  deleteText = "Delete",
  onDelete,
  editLabel,
  onEdit,
  rowClassName = "",
  children,
}: {
  /** The name of the row, for the group around it. */
  label: string;
  deleteLabel: string;
  deleteText?: string;
  onDelete(): void;
  editLabel?: string;
  onEdit?(): void;
  rowClassName?: string;
  children: ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drag = useRef<{ x: number; y: number; from: number; to: number; swiping: boolean; width: number } | null>(
    null,
  );
  // A swipe ends in a click on whatever was under the finger; that click is not a tap.
  const swiped = useRef(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button > 0) return;
    swiped.current = false;
    const { clientX: x, clientY: y } = event;
    drag.current = { x, y, from: offset, to: offset, swiping: false, width: event.currentTarget.offsetWidth };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) drag.current = null;
      if (Math.abs(dx) <= 10 || !drag.current) return;
      d.swiping = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    d.to = onEdit ? d.from + dx : Math.min(0, d.from + dx);
    setOffset(d.to);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.swiping) return;
    swiped.current = true;
    setDragging(false);
    const far = Math.max(SWIPE_ACT, d.width / 2);
    if (d.to <= -far) leave();
    else if (onEdit && d.to >= far) {
      setOffset(0);
      onEdit();
    } else if (d.to < -SWIPE_OPEN / 2) setOffset(-SWIPE_OPEN);
    else if (onEdit && d.to > SWIPE_OPEN / 2) setOffset(SWIPE_OPEN);
    else setOffset(0);
  };
  // Slide out and close the gap (app.css .is-leaving), then delete.
  const leave = () => {
    setLeaving(true);
    window.setTimeout(onDelete, LEAVE_MS);
  };
  const onPointerCancel = () => {
    if (drag.current) setOffset(drag.current.from);
    drag.current = null;
    setDragging(false);
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={`item-swipe${leaving ? " is-leaving" : ""}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOffset(0);
      }}
    >
      {onEdit && (
        <button
          type="button"
          className="item-edit"
          aria-label={editLabel}
          onFocus={() => setOffset(SWIPE_OPEN)}
          onClick={() => {
            setOffset(0);
            onEdit();
          }}
        >
          <Icon name="pen" size={20} />
          <span>Edit</span>
        </button>
      )}
      <button
        type="button"
        className="item-delete"
        aria-label={deleteLabel}
        onFocus={() => setOffset(-SWIPE_OPEN)}
        onClick={leave}
      >
        <Icon name="trash" size={20} />
        <span>{deleteText}</span>
      </button>
      <div
        className={`item-row${dragging ? " is-dragging" : ""}${rowClassName ? ` ${rowClassName}` : ""}`}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          // Swallow the click that ends a swipe, and close an open row on a tap.
          if (!swiped.current && offset === 0) return;
          event.preventDefault();
          event.stopPropagation();
          if (swiped.current) swiped.current = false;
          else setOffset(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}
