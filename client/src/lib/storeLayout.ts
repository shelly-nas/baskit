/**
 * Puts list items in the order of a walk through a Dutch supermarket (FR-006).
 * The section comes from the supermarket category when the item has one
 * (added from an offer or product), otherwise from words in the name. When
 * several words match, the longest wins: "melkchocolade" is sweets, not dairy.
 */
import type { ListItem } from "../lists/types";

/** Sections in shop order, with their label. */
export const SECTIONS = [
  { key: "produce", label: "Vegetables and fruit" },
  { key: "bakery", label: "Bakery" },
  { key: "meatAndFish", label: "Meat and fish" },
  { key: "cheeseAndCuts", label: "Cheese and cold cuts" },
  { key: "dairy", label: "Dairy and eggs" },
  { key: "meals", label: "Meals and salads" },
  { key: "breakfast", label: "Breakfast and spreads" },
  { key: "pastaAndWorld", label: "Pasta, rice and world food" },
  { key: "pantry", label: "Soups, sauces and tins" },
  { key: "sweets", label: "Sweets, biscuits and snacks" },
  { key: "coffeeAndTea", label: "Coffee and tea" },
  { key: "drinks", label: "Drinks" },
  { key: "frozen", label: "Frozen" },
  { key: "household", label: "Household" },
  { key: "personalCare", label: "Personal care and baby" },
  { key: "other", label: "Other" },
] as const;

export type Section = (typeof SECTIONS)[number]["key"];

/** Words in a category or item name, per section; lower case, Dutch. */
const WORDS: Partial<Record<Section, string[]>> = {
  produce: [
    "groente",
    "fruit",
    "aardappel",
    "appel",
    "banaan",
    "bananen",
    "tomaat",
    "tomaten",
    "komkommer",
    "sla",
    "ui",
    "uien",
    "paprika",
    "wortel",
    "peer",
    "peren",
    "druiven",
    "citroen",
    "avocado",
    "champignon",
    "broccoli",
    "spinazie",
    "courgette",
    "prei",
    "knoflook",
    "sinaasappel",
    "mandarijn",
    "aardbei",
    "bloemkool",
    "andijvie",
    "boontjes",
    "kiwi",
    "mango",
    "meloen",
  ],
  bakery: [
    "bakkerij",
    "brood",
    "bolletje",
    "bollen",
    "croissant",
    "beschuit",
    "krentenbol",
    "stokbrood",
    "pistolet",
    "cracker",
  ],
  meatAndFish: [
    "vlees",
    "vis",
    "kip",
    "kipfilet",
    "gehakt",
    "rundvlees",
    "varkensvlees",
    "speklapjes",
    "spek",
    "worst",
    "rookworst",
    "hamburger",
    "schnitzel",
    "zalm",
    "kabeljauw",
    "garnalen",
    "vegetarisch",
    "vegan",
  ],
  cheeseAndCuts: ["kaas", "vleeswaren", "ham", "salami", "rookvlees", "filet americain", "leverworst", "boterhamworst"],
  dairy: [
    "zuivel",
    "eieren",
    "ei",
    "melk",
    "karnemelk",
    "yoghurt",
    "kwark",
    "vla",
    "boter",
    "roomboter",
    "room",
    "slagroom",
    "margarine",
  ],
  meals: ["maaltijd", "maaltijden", "salade", "pizza"],
  breakfast: [
    "ontbijt",
    "beleg",
    "hagelslag",
    "pindakaas",
    "jam",
    "muesli",
    "cornflakes",
    "havermout",
    "honing",
    "chocoladepasta",
    "granola",
  ],
  pastaAndWorld: [
    "pasta",
    "rijst",
    "wereldkeuken",
    "spaghetti",
    "macaroni",
    "penne",
    "noedels",
    "tortilla",
    "wraps",
    "couscous",
  ],
  pantry: [
    "soep",
    "saus",
    "sauzen",
    "kruiden",
    "olie",
    "conserven",
    "ketchup",
    "mayonaise",
    "mosterd",
    "azijn",
    "peper",
    "zout",
    "bouillon",
    "tomatenpuree",
    "tonijn",
    "bonen",
    "meel",
    "suiker",
  ],
  sweets: [
    "koek",
    "koekjes",
    "snoep",
    "chocolade",
    "melkchocolade",
    "chips",
    "borrel",
    "snacks",
    "tussendoortjes",
    "drop",
    "nootjes",
    "pinda",
    "kaasstengels",
    "stroopwafels",
    "reep",
  ],
  coffeeAndTea: ["koffie", "koffiebonen", "thee", "cappuccino"],
  drinks: ["frisdrank", "sappen", "sap", "water", "bier", "wijn", "drank", "cola", "limonade", "ranja", "aperitieven"],
  frozen: ["diepvries", "ijs", "ijsjes", "friet", "patat"],
  household: [
    "huishouden",
    "wc-papier",
    "toiletpapier",
    "keukenrol",
    "wasmiddel",
    "afwasmiddel",
    "vaatwas",
    "vuilniszak",
    "schoonmaak",
    "allesreiniger",
  ],
  personalCare: [
    "drogisterij",
    "verzorging",
    "baby",
    "gezondheid",
    "tandpasta",
    "tandenborstel",
    "shampoo",
    "douchegel",
    "zeep",
    "deodorant",
    "luiers",
    "scheermesjes",
  ],
};

export function sectionOf(item: Pick<ListItem, "name" | "category">): Section {
  if (item.category?.trim()) {
    const fromCategory = match(item.category);
    if (fromCategory !== "other") return fromCategory;
  }
  return match(item.name);
}

export type StoreGroup<T> = { section: Section; label: string; items: T[] };

/** [items] grouped by section, sections in shop order, empty ones left out. */
export function groupByShop<T extends Pick<ListItem, "name" | "category">>(items: T[]): StoreGroup<T>[] {
  const bySection = new Map<Section, T[]>();
  for (const item of items) {
    const section = sectionOf(item);
    bySection.set(section, [...(bySection.get(section) ?? []), item]);
  }
  return SECTIONS.filter((s) => bySection.has(s.key)).map((s) => ({
    section: s.key,
    label: s.label,
    items: bySection.get(s.key)!,
  }));
}

function match(text: string): Section {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .filter(Boolean);
  const joined = words.join(" ");
  let best: Section = "other";
  let bestLength = 0;
  for (const [section, keywords] of Object.entries(WORDS) as [Section, string[]][]) {
    for (const keyword of keywords) {
      // A whole word ("ui" not in "fruit"), a phrase, or the start or end of
      // a compound word ("kipfilet", "volkorenbrood") of 4+ letters.
      const matches = keyword.includes(" ")
        ? joined.includes(keyword)
        : words.some((w) => w === keyword || (keyword.length >= 4 && (w.startsWith(keyword) || w.endsWith(keyword))));
      if (matches && keyword.length > bestLength) {
        best = section;
        bestLength = keyword.length;
      }
    }
  }
  return best;
}
