import { countFromQuantity, dealLabel, expiry, perUnit, price } from "./format";

describe("formatting", () => {
  it("writes prices the Dutch way", () => {
    expect(price(1.5)).toBe("€1,50");
    expect(price(12)).toBe("€12,00");
  });

  it("writes a price per kilo, liter or piece", () => {
    expect(perUnit({ value: 3.98, unit: "kg" })).toBe("€3,98/kg");
    expect(perUnit({ value: 1.2, unit: "l" })).toBe("€1,20/l");
    expect(perUnit({ value: 0.25, unit: "stuk" })).toBe("€0,25 each");
  });

  it("keeps only the deal from a supermarket's deal text", () => {
    expect(dealLabel("50% KORTING | Alle AH Donuts van de bakkerij")).toBe("50% KORTING");
    expect(dealLabel("  2   voor  €3 ")).toBe("2 voor €3");
    expect(dealLabel(" | 1+1 gratis")).toBe("1+1 gratis");
  });

  it("says when an offer ends", () => {
    const now = new Date(2026, 10, 29, 10);
    expect(expiry(new Date(2026, 10, 29, 23).toISOString(), now)).toBe("Ends today");
    expect(expiry(new Date(2026, 10, 30).toISOString(), now)).toBe("Ends tomorrow");
    expect(expiry(new Date(2026, 11, 2).toISOString(), now)).toBe("Ends in 3 days");
    expect(expiry(new Date(2026, 11, 12).toISOString(), now)).toBe("Until 12-12");
  });

  it("reads a count from a quantity, not a size", () => {
    expect(countFromQuantity(null)).toBe(1);
    expect(countFromQuantity("3")).toBe(3);
    expect(countFromQuantity("2x")).toBe(2);
    expect(countFromQuantity("4 stuks")).toBe(4);
    expect(countFromQuantity("500 g")).toBe(1);
    expect(countFromQuantity("0")).toBe(1);
  });
});
