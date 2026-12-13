import { useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { reloadApp, watchForNewBuild } from "../lib/newBuild";
import * as storage from "../lib/storage";
import { useAppVersion } from "../lib/appVersion";
import { notesFor } from "../lib/releaseNotes";
import { useTour } from "./Tour";

/**
 * One watch for a newer build, shared by the prompt and the profile: the
 * entry script of the newest build deployed, or null while this one is
 * current. Watching starts with the first component that asks.
 */
let fresh: string | null = null;
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  stop ??= watchForNewBuild((script) => {
    fresh = script;
    listeners.forEach((notify) => notify());
  });
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stop?.();
      stop = null;
      fresh = null;
    }
  };
}

/** The newest build's entry script when one is out, else null. */
export const useNewBuild = () => useSyncExternalStore(subscribe, () => fresh);

/** The build whose prompt was dismissed; an even newer build asks again. */
const DISMISSED_KEY = "baskit.update.dismissed";

/**
 * "A new version is available" with an Update button, once a newer build is
 * deployed. Asked rather than done: a reload in the middle of an edit would
 * throw away what was being typed. It can be dismissed for that build; the
 * update then waits in the profile. Floats above the tab bar.
 */
export function UpdatePrompt() {
  const build = useNewBuild();
  const [dismissed, setDismissed] = useState(() => storage.read(DISMISSED_KEY));

  if (!build || build === dismissed) return null;
  return (
    <div className="update-prompt alert alert-info" role="status">
      <span>A new version is available</span>
      <span className="update-prompt-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void reloadApp()}>
          Update
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm icon-btn"
          aria-label="Dismiss"
          onClick={() => {
            storage.write(DISMISSED_KEY, build);
            setDismissed(build);
          }}
        >
          <Icon name="close" size={16} />
        </button>
      </span>
    </div>
  );
}

/**
 * The profile's App section: the running version, always, and the way to
 * install a newer one when it is out. Otherwise a Reload button: the hard
 * refresh a home-screen app has no gesture for. The sign-in stays. Below it,
 * folded, what is new in this version (lib/releaseNotes.ts).
 */
export function AppVersion() {
  const version = useAppVersion();
  const build = useNewBuild();
  const note = notesFor(version);
  const tour = useTour();

  return (
    <section className="section" aria-labelledby="app-heading">
      <h2 id="app-heading" className="t-label">
        App
      </h2>
      <div className="card app-version">
        <span className="app-version-text">
          <span>{version ? `Version ${version}` : "Version unknown"}</span>
          {build && <span className="badge badge-info">Update available</span>}
        </span>
        {build ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void reloadApp()}>
            Update
          </button>
        ) : (
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void reloadApp()}>
            Reload
          </button>
        )}
      </div>
      {note && (
        <details className="card whats-new">
          <summary>
            <span>What's new in {note.version}</span>
            <Icon name="chevron" size={16} />
          </summary>
          <ul>
            {note.notes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {note.tour && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={tour.start}>
              Show me around
            </button>
          )}
        </details>
      )}
    </section>
  );
}
