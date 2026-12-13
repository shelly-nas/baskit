import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Lazy pages load on first use; a slow machine (the Pi) needs more than 1 s.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no matchMedia; the app asks it for the system theme.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }),
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// jsdom has no PointerEvent; a MouseEvent with a pointer id is enough for swipes.
if (!("PointerEvent" in window)) {
  class PointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  Object.assign(window, { PointerEvent });
}

// Offer hints are kept for 30 minutes; every test starts without them.
import { clearItemDeals } from "../offers/itemDeals";
beforeEach(clearItemDeals);

import { clearAppVersion } from "../lib/appVersion";
beforeEach(clearAppVersion);

import { clearFavoriteDeals } from "../offers/favoriteDeals";
beforeEach(clearFavoriteDeals);
