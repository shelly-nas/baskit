/**
 * What changed for the user, per release, newest first; written by hand when
 * a release changes something people notice. The profile's App section shows
 * the notes of the running version (or the newest before it). A release with
 * `tour` changes how Baskit works: after updating, people get one card with
 * its notes and the offer to walk through the app again.
 */
export type ReleaseNote = { version: string; notes: string[]; tour?: boolean };

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "2.12.0",
    notes: [
      "Favorites searches while you type; clear the search with the cross in the field.",
      "Swipe a favorite left to remove it (with Undo), or right to rename it, for example to make “Pindakaas” more specific.",
      "With only one kind of favorite, the list has no headings.",
    ],
  },
  {
    version: "2.11.0",
    tour: true,
    notes: [
      "Favorites has the search of Products: every match, cheapest per unit first, with the same filters. Tap a product to see it, open it at the store's website, and make it a favorite.",
      "A favorite is either “This product” or “By name”. This product is now followed at every one of your stores that sells it, not only the store you found it at; your stores in the profile decide where Baskit looks for both.",
    ],
  },
  {
    version: "2.10.0",
    notes: [
      "Your lists stay where you put them: hold a list and drag it up or down. Adding items no longer moves a list to the top.",
      "Products loads more results on its own as you scroll down.",
    ],
  },
  {
    version: "2.9.2",
    notes: ["Admin: the options menu of an account under Users and usage shows in full again, above the card."],
  },
  {
    version: "2.9.1",
    notes: [
      "More names no store sells get a suggestion that is sold: “Blauwebessen vriezer” offers “Change to Blauwe bessen”.",
    ],
  },
  {
    version: "2.9.0",
    notes: ["Items you type land in the right shop section more often: a name Baskit does not know by its words, like “labneh”, gets the section the stores sell it in."],
  },
  {
    version: "2.8.1",
    notes: ["A list shows its offers and spelling hints about twice as fast."],
  },
  {
    version: "2.8.0",
    notes: ["After adding an offer to a list, “Open list” in the message takes you straight there."],
  },
  {
    version: "2.7.1",
    notes: ["Favorites on offer moved to the star at the top of a list, next to Share, with a red count."],
  },
  {
    version: "2.7.0",
    notes: [
      "In a list, the tag in the add field shows only your favorites that are on offer now, with store and price, and counts the ones not on the list yet.",
    ],
  },
  {
    version: "2.6.0",
    notes: [
      "Favorites no longer fill the top of a list. Tap the star in the add field: + puts a favorite on the list, a check shows it is on it, and a tap on the check takes it off.",
    ],
  },
  {
    version: "2.5.1",
    notes: ["The tab bar's selection moves the same way left and right; it no longer shoots past on the way right."],
  },
  {
    version: "2.5.0",
    tour: true,
    notes: [
      "Tabs in a new order: Lists, Favorites, Products. Offers is now called Products.",
      "Products shows only your stores; filters sit behind the Filters button at the top.",
      "The walkthrough has examples, and explains the red dot on shared lists.",
    ],
  },
  {
    version: "2.4.1",
    notes: ["Your stores takes less room: one row per store, with Mine, Sometimes or Never beside it."],
  },
  {
    version: "2.4.0",
    tour: true,
    notes: [
      "How Baskit works: a short walkthrough, from your profile at any time.",
      "What's new: these notes, under App in your profile.",
    ],
  },
  {
    version: "2.3.0",
    notes: [
      "A red count on Offers when your stores have new offers.",
      "A red dot on a shared list when someone else adds items.",
    ],
  },
  {
    version: "2.2.0",
    tour: true,
    notes: [
      "Baskit opens on your lists.",
      "Your stores in the profile: My store, Sometimes or Never, for the whole app.",
      "Searching compares every product by price per unit.",
      "List items are plain names; a dotted line marks a name no store sells.",
      "A red count on Lists for a list shared with you. Toasts can be closed.",
    ],
  },
  {
    version: "2.1.0",
    notes: ["Unpick an offer you picked; the tag then shows its store, like “@ Lidl”."],
  },
];

/** -1, 0 or 1 for "2.10.0" against "2.9.1". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The notes of [version], or of the newest release before it; null without any. */
export function notesFor(version: string | null): ReleaseNote | null {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return null;
  return RELEASE_NOTES.find((n) => compareVersions(n.version, version) <= 0) ?? null;
}
