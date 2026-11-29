/**
 * Device storage in localStorage. The keys and the encoding are the ones the
 * Flutter app used (shared_preferences on the web: a "flutter." prefix and a
 * JSON-encoded value), so a user who was signed in there stays signed in.
 */
const PREFIX = "flutter.";

export function read(key: string): string | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working
    // for this visit.
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // See write().
  }
}

/** Removes every key (without the prefix) that [match] accepts. */
export function removeWhere(match: (key: string) => boolean): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX) && match(key.slice(PREFIX.length))) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // See write().
  }
}
