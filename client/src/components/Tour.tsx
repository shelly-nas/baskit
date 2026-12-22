import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useAppVersion } from "../lib/appVersion";
import { compareVersions, notesFor, type ReleaseNote } from "../lib/releaseNotes";
import * as storage from "../lib/storage";
import { Icon } from "./Icon";

/**
 * "How Baskit works": a walkthrough that dims the app, lights up one control
 * at a time and explains it in a small card (Next, Back, Skip). A new account
 * gets it once; the profile has a button to see it again. Controls are found
 * by their `data-tour` attribute; a step about something a new user does not
 * have yet (an item on offer) shows a small picture of it in the card instead.
 */

type Step = {
  /** The page the step is on; the tour goes there first. */
  route: string;
  /** `data-tour` of the control to light up; none: the card in the middle. */
  target?: string;
  title: string;
  body: string;
  /** A small picture of what is explained, when it is not on screen. */
  preview?: ReactNode;
};

const STEPS: Step[] = [
  {
    route: "/lists",
    title: "Welcome to Baskit",
    body: "Your shopping list, with an eye on the offers. A quick look around takes a minute.",
  },
  {
    route: "/lists",
    target: "new-list",
    title: "Start with a list",
    body: "One for the week, or one per shop. Hold a list to drag it into your own order. Inside a list, the share button lets your household add and check off too.",
  },
  {
    route: "/lists",
    title: "Write plain names",
    body: "Type “chocomel”, not one brand at one store. Baskit puts it in its shop section and finds the offers behind it.",
    preview: (
      <div className="tour-preview">
        <span className="chip chip-sm">Chocomel Vol</span>
        <span className="chip chip-sm">Chocomel Light</span>
      </div>
    ),
  },
  {
    route: "/lists",
    title: "On offer",
    body: "Something on your list is on offer at your stores. Tap the tag to see where, cheapest per litre or kilo first. Pick one to note it behind the item; tap again to change or unpick it.",
    preview: (
      <div className="tour-preview tour-preview-row">
        <span>Chocomel</span>
        <span className="item-hint">
          <Icon name="tag" size={16} />
          On offer
        </span>
        <span className="item-hint is-picked">
          <Icon name="tag" size={16} />@ Lidl
        </span>
      </div>
    ),
  },
  {
    route: "/lists",
    title: "A dotted line",
    body: "No store sells this name, usually a typo. Tap the item and fix it in one tap.",
    preview: (
      <div className="tour-preview tour-preview-row">
        <span className="item-unknown">Chocomle</span>
      </div>
    ),
  },
  {
    route: "/lists",
    title: "In the shop",
    body: "Check items off as you go. They wait under Completed, so next week you uncheck them instead of typing them again. Swipe an item left to delete it.",
    preview: (
      <div className="tour-preview tour-preview-row">
        <span className="tour-check" aria-hidden="true">
          <Icon name="check" size={14} />
        </span>
        <span className="tour-done">Brood</span>
      </div>
    ),
  },
  {
    route: "/lists",
    target: "tab-lists",
    title: "Shared lists",
    body: "A red count on Lists means news on a shared list: someone added items, or shared a new list with you. The list itself gets a red dot until you open it. Checking off is no news.",
    preview: (
      <div className="tour-preview tour-examples">
        <div className="tour-example">
          <span className="tabbar-icon">
            <Icon name="list" />
            <span className="tab-badge">1</span>
          </span>
          <span>Lists</span>
        </div>
        <div className="tour-example tour-example-card">
          <span className="tour-example-top">
            <b>Household</b>
            <span className="news-dot" />
          </span>
          <span className="t-small">
            <span className="list-card-news">Bram added items · </span>2/6 items completed
          </span>
        </div>
      </div>
    ),
  },
  {
    route: "/favorites",
    target: "add-favorite",
    title: "Favorites",
    body: "Things you buy often. Search here like in Products and tap a product to make it a favorite. Swipe one left to remove it, right to rename it. In a list, the star at the top shows the ones on offer now: + puts one on the list, a check means it is on it.",
    preview: (
      <div className="tour-preview tour-examples">
        <div className="tour-example tour-example-card">
          <b>Pindakaas</b>
          <span className="t-small">By name: every pindakaas on offer at your stores, any brand.</span>
        </div>
        <div className="tour-example tour-example-card">
          <b>Calvé Pindakaas 350 g</b>
          <span className="t-small">This product: only this one, at each of your stores.</span>
        </div>
        <div className="tour-example tour-example-card">
          <span className="tour-example-top">
            <b>Halfvolle melk</b>
            <span className="item-hint">
              <Icon name="tag" size={16} />
              On offer
            </span>
          </span>
          <span className="t-small">Tap it: Lidl €0,99, Jumbo €1,09.</span>
        </div>
      </div>
    ),
  },
  {
    route: "/offers",
    target: "search",
    title: "Is it a good deal?",
    body: "In Products, search something like “chocomel”: every one of them, ranked by price per litre, offers and regular prices together.",
  },
  {
    route: "/offers",
    target: "filters",
    title: "Filters",
    body: "Without a search, Products shows this week's offers at your stores. Filters keeps the rest out of the way: on offer only, a category, the order.",
  },
  {
    route: "/offers",
    target: "tabs",
    title: "Red counts",
    body: "News shows as a red count: favorites on offer on Favorites, new offers at your stores on Products.",
    preview: (
      <div className="tour-preview tour-preview-row">
        <span className="tabbar-icon">
          <Icon name="tag" />
          <span className="tab-badge">2</span>
        </span>
        <span>2 of your stores have new offers</span>
      </div>
    ),
  },
  {
    route: "/profile",
    target: "stores",
    title: "Your stores",
    body: "Tell Baskit where you shop. Mine comes first, Sometimes is worth a trip for a good offer, Never is hidden everywhere, also in Products.",
  },
  {
    route: "/profile",
    target: "tour",
    title: "Find this again",
    body: "This walkthrough stays here in your profile.",
  },
];

type TourState = { start(): void };
const TourContext = createContext<TourState>({ start: () => {} });
export const useTour = () => useContext(TourContext);

/** How long to wait for a page to show the control of a step. */
const FIND_MS = 2000;
/** The newest release whose "what's new" card this device showed. */
const NOTES_SEEN_KEY = "baskit.notes.seen";

export function TourProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<number | null>(null);
  const started = useRef(false);

  const start = useCallback(() => {
    started.current = true;
    setStep(0);
  }, []);

  // A new account sees it once, on its first visit.
  useEffect(() => {
    if (auth.user?.tour_done === false && !started.current) start();
  }, [auth.user?.tour_done, start]);

  // After an update that changes how Baskit works: once per device, what is new, with the offer to look around.
  const version = useAppVersion();
  const [whatsNew, setWhatsNew] = useState<ReleaseNote | null>(null);
  useEffect(() => {
    const note = notesFor(version);
    if (!note?.tour || auth.user?.tour_done === undefined) return;
    const seen = storage.read(NOTES_SEEN_KEY);
    if (seen && compareVersions(note.version, seen) <= 0) return;
    storage.write(NOTES_SEEN_KEY, note.version);
    // A new account gets the whole walkthrough instead.
    if (auth.user.tour_done) setWhatsNew(note);
  }, [version, auth.user?.tour_done]);

  const finish = useCallback(() => {
    setStep(null);
    navigate("/lists");
    if (auth.user?.tour_done === false) auth.updateProfile({ tourDone: true }).catch(() => undefined);
  }, [auth, navigate]);

  return (
    <TourContext.Provider value={{ start }}>
      {children}
      {whatsNew && step === null && (
        <WhatsNew
          note={whatsNew}
          onLater={() => setWhatsNew(null)}
          onTour={() => {
            setWhatsNew(null);
            start();
          }}
        />
      )}
      {step !== null && (
        <TourStep
          key={step}
          step={STEPS[step]}
          index={step}
          onBack={step > 0 ? () => setStep(step - 1) : undefined}
          onNext={step < STEPS.length - 1 ? () => setStep(step + 1) : finish}
          onSkip={finish}
        />
      )}
    </TourContext.Provider>
  );
}

function TourStep({
  step,
  index,
  onBack,
  onNext,
  onSkip,
}: {
  step: Step;
  index: number;
  onBack?(): void;
  onNext(): void;
  onSkip(): void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const last = index === STEPS.length - 1;

  // Go to the step's page, then find its control (a lazy page takes a moment).
  useEffect(() => {
    if (location.pathname !== step.route) navigate(step.route);
  }, [step.route]);

  useLayoutEffect(() => {
    setRect(null);
    if (!step.target) return;
    let frame = 0;
    const until = Date.now() + FIND_MS;
    const find = () => {
      const element = [...document.querySelectorAll<HTMLElement>(`[data-tour="${step.target}"]`)].find(
        (e) => e.getClientRects().length > 0,
      );
      if (element) {
        // A tall part (all your stores) from its top, else in the middle.
        const tall = element.getBoundingClientRect().height > window.innerHeight * 0.5;
        element.scrollIntoView?.({ block: tall ? "start" : "center" });
        setRect(element.getBoundingClientRect());
      } else if (Date.now() < until) frame = requestAnimationFrame(find);
    };
    find();
    const measure = () => {
      const element = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (element) setRect(element.getBoundingClientRect());
    };
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step.target, location.pathname]);

  useEffect(() => {
    next.current?.focus();
  }, []);

  const PAD = 6;
  const spot: CSSProperties | undefined = rect
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : undefined;
  // The card below the control when there is room, else above it, else at the bottom of the screen over it
  // (a part taller than the screen); in the middle without a control. Always on screen.
  const ROOM = 240;
  const card: CSSProperties | undefined = !rect
    ? undefined
    : window.innerHeight - rect.bottom - PAD >= ROOM
      ? { top: rect.bottom + PAD + 12 }
      : rect.top - PAD >= ROOM
        ? { bottom: window.innerHeight - rect.top + PAD + 12 }
        : { bottom: "max(16px, env(safe-area-inset-bottom))" };

  return (
    <div
      className={`tour${rect ? "" : " is-centered"}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") onSkip();
        if (event.key === "ArrowRight") onNext();
        if (event.key === "ArrowLeft") onBack?.();
      }}
    >
      {spot ? (
        // A tap on what is lit up goes on, as Next does.
        <div className="tour-spot" style={spot} onClick={onNext} aria-hidden="true" />
      ) : (
        <div className="tour-dim" aria-hidden="true" />
      )}
      <div
        className="tour-card"
        style={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
      >
        <p className="tour-count">
          {index + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title" className="t-heading">
          {step.title}
        </h2>
        <p id="tour-body" className="tour-body">
          {step.body}
        </p>
        {step.preview}
        <div className="tour-actions">
          {!last && (
            <button type="button" className="btn btn-quiet btn-sm" onClick={onSkip}>
              Skip
            </button>
          )}
          <span className="tour-spacer" />
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              Back
            </button>
          )}
          <button ref={next} type="button" className="btn btn-primary btn-sm" onClick={onNext}>
            {index === 0 ? "Show me" : last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** What is new after an update, in the tour's card: look around, or later (it stays in the profile). */
function WhatsNew({ note, onLater, onTour }: { note: ReleaseNote; onLater(): void; onTour(): void }) {
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    go.current?.focus();
  }, []);
  return (
    <div className="tour is-centered" onKeyDown={(event) => event.key === "Escape" && onLater()}>
      <div className="tour-dim" aria-hidden="true" />
      <div className="tour-card" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
        <p className="tour-count">Updated</p>
        <h2 id="whats-new-title" className="t-heading">
          What's new in Baskit {note.version}
        </h2>
        <ul className="tour-notes">
          {note.notes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="tour-actions">
          <button type="button" className="btn btn-quiet btn-sm" onClick={onLater}>
            Later
          </button>
          <span className="tour-spacer" />
          <button ref={go} type="button" className="btn btn-primary btn-sm" onClick={onTour}>
            Show me around
          </button>
        </div>
      </div>
    </div>
  );
}
