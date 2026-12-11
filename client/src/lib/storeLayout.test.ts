import { groupByShop, sectionOf } from "./storeLayout";

const section = (name: string, category: string | null = null) => sectionOf({ name, category });

describe("shop layout", () => {
  it("finds the section from words in the name", () => {
    expect(section("Appels")).toBe("produce");
    expect(section("Volkorenbrood")).toBe("bakery");
    expect(section("Kipfilet")).toBe("meatAndFish");
    expect(section("Wc-papier")).toBe("household");
    expect(section("Filet americain")).toBe("cheeseAndCuts");
    expect(section("Something else")).toBe("other");
  });

  it("knows common items beyond the plain section words", () => {
    expect(section("Feta (blok)")).toBe("cheeseAndCuts");
    expect(section("Krieltjes")).toBe("produce");
    expect(section("Lavas")).toBe("bakery");
    expect(section("Falafel")).toBe("meatAndFish");
    expect(section("Cranberry gedroogd")).toBe("snacks");
    expect(section("Batterijen AA")).toBe("household");
  });

  it("lets the longest word win", () => {
    expect(section("Melkchocolade")).toBe("sweets");
  });

  it("does not match a short word inside another", () => {
    // "ui" is in "fruit", but only counts as a whole word.
    expect(section("Fruitsap")).toBe("produce");
    expect(section("Rode ui")).toBe("produce");
  });

  it("takes an item's Baskit category as it is", () => {
    expect(section("Lekker", "alcohol")).toBe("alcohol");
    expect(section("Appels", "snacks")).toBe("snacks");
  });

  it("splits sweets from crisps and drinks from beer and wine", () => {
    expect(section("Chips naturel")).toBe("snacks");
    expect(section("Stroopwafels")).toBe("sweets");
    expect(section("Rode wijn")).toBe("alcohol");
    expect(section("Cola zero")).toBe("drinks");
  });

  it("prefers the supermarket category of an older item", () => {
    expect(section("Lekker", "Zuivel, eieren")).toBe("dairy");
    expect(section("Appels", "Onbekend")).toBe("produce");
  });

  it("groups items in shop order and leaves out empty sections", () => {
    const groups = groupByShop([
      { name: "Wc-papier", category: null },
      { name: "Appels", category: null },
      { name: "Peren", category: null },
    ]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.name)])).toEqual([
      ["Vegetables and fruit", ["Appels", "Peren"]],
      ["Household and pets", ["Wc-papier"]],
    ]);
  });
});
