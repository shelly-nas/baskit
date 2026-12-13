import { useEffect, useState } from "react";

let asked: Promise<string | null> | null = null;

/** The running release ("2.4.0") from /api/health, asked once per visit; null when unknown. */
export function appVersion(): Promise<string | null> {
  asked ??= fetch("/api/health")
    .then((response) => (response.ok ? response.json() : null))
    .then((health) => (typeof health?.version === "string" ? health.version : null))
    .catch(() => null)
    .then((version) => {
      // Ask again next time when it was not known (no connection).
      if (version === null) asked = null;
      return version;
    });
  return asked;
}

/** Forget the answer (tests). */
export function clearAppVersion() {
  asked = null;
}

export function useAppVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void appVersion().then((v) => !cancelled && setVersion(v));
    return () => {
      cancelled = true;
    };
  }, []);
  return version;
}
