import { initialsOf } from "./initials";

it("takes up to two initials", () => {
  expect(initialsOf("Anna de Vries")).toBe("AD");
  expect(initialsOf(" bram ")).toBe("B");
  expect(initialsOf("")).toBe("");
});
