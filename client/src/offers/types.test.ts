import { byUnitPrice, compareText, type Offer } from "./types";

const offer = (price: number, perUnit: number | null) =>
  ({ price, pricePerUnit: perUnit === null ? null : { value: perUnit, unit: "l" } }) as Offer;

describe("compare helpers", () => {
  it("takes the name without pack size and store brand, at most two words", () => {
    expect(compareText("AH Halfvolle melk 1 liter")).toBe("Halfvolle melk");
    expect(compareText("Chocomel 6 x 200 ml")).toBe("Chocomel");
    expect(compareText("Jumbo Pindakaas met stukjes pinda 350g")).toBe("Pindakaas met");
    expect(compareText("500 g")).toBe("500 g");
  });

  it("sorts cheapest per unit first, then by price, unknown pack sizes last", () => {
    const sorted = [offer(3, null), offer(2, 2), offer(1, null), offer(1.5, 2), offer(4, 1)].sort(byUnitPrice);
    expect(sorted.map((o) => [o.price, o.pricePerUnit?.value ?? null])).toEqual([
      [4, 1],
      [1.5, 2],
      [2, 2],
      [1, null],
      [3, null],
    ]);
  });
});
