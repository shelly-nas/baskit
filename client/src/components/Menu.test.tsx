import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Menu } from "./Menu";

const rect = (top: number, height: number) =>
  ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {} }) as DOMRect;

/** Places the menu button at `buttonTop`, the open menu right below it, and a tab bar at the bottom. */
function layout(buttonTop: number, tabbarTop: number | null) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains("menu-root")) return rect(buttonTop, 44);
    if (this.classList.contains("menu-popover")) return rect(buttonTop + 52, 140);
    if (this.classList.contains("tabbar")) return rect(tabbarTop ?? 0, 64);
    return rect(0, 0);
  });
  if (tabbarTop !== null) {
    const tabbar = document.createElement("nav");
    tabbar.className = "tabbar";
    document.body.append(tabbar);
  }
}

const select = vi.fn();
const items = [
  { label: "Make admin", onSelect: select },
  { label: "Disable account", onSelect: vi.fn(), danger: true },
];

beforeEach(() => {
  Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.querySelector(".tabbar")?.remove();
});

it("opens downward when there is room", async () => {
  layout(100, 720);
  render(<Menu label="Options" items={items} />);
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  expect(screen.getByRole("menu")).not.toHaveClass("opens-up");
  await userEvent.click(screen.getByRole("menuitem", { name: "Make admin" }));
  expect(select).toHaveBeenCalled();
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it("opens upward instead of running behind the tab bar", async () => {
  layout(600, 720);
  render(<Menu label="Options" items={items} />);
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  expect(screen.getByRole("menu")).toHaveClass("opens-up");
  expect(screen.getByRole("menuitem", { name: "Disable account" })).toBeInTheDocument();
});

it("opens upward at the foot of the screen without a tab bar", async () => {
  layout(680, null);
  render(<Menu label="Options" items={items} />);
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  expect(screen.getByRole("menu")).toHaveClass("opens-up");
});

it("ignores a tab bar at the top (wide screens) and stays down without room above", async () => {
  layout(40, 16);
  Object.defineProperty(window, "innerHeight", { value: 200, configurable: true });
  render(<Menu label="Options" items={items} />);
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  expect(screen.getByRole("menu")).not.toHaveClass("opens-up");
});

it("closes on Escape and on a tap outside", async () => {
  layout(100, 720);
  render(
    <>
      <Menu label="Options" items={items} />
      <p>Outside</p>
    </>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  await userEvent.click(screen.getByText("Outside"));
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});

it("renders the menu outside a clipping card, fixed below the button", async () => {
  layout(100, 720);
  render(
    <ul className="card item-list" style={{ overflow: "hidden" }}>
      <li>
        <Menu label="Options" items={items} />
      </li>
    </ul>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  const menu = screen.getByRole("menu");
  expect(menu.closest(".item-list")).toBeNull();
  expect(menu.parentElement).toBe(document.body);
  expect(menu.style.top).toBe("152px");
  expect(menu.style.bottom).toBe("");
  await userEvent.click(screen.getByRole("menuitem", { name: "Make admin" }));
  expect(select).toHaveBeenCalled();
});

it("anchors an upward menu above the button", async () => {
  layout(600, 720);
  render(<Menu label="Options" items={items} />);
  await userEvent.click(screen.getByRole("button", { name: "Options" }));
  expect(screen.getByRole("menu").style.bottom).toBe("208px");
  expect(screen.getByRole("menu").style.top).toBe("");
});
