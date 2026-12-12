import { act, render, screen } from "@testing-library/react";
import { ToastProvider, useToast } from "./Toast";

function Trigger() {
  const toast = useToast();
  return <button onClick={() => toast("Saved")}>go</button>;
}

it("hides a toast after a moment", () => {
  vi.useFakeTimers();
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
  act(() => screen.getByText("go").click());
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  act(() => vi.advanceTimersByTime(2500));
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  vi.useRealTimers();
});

it("closes a toast at once with its close button", () => {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
  act(() => screen.getByText("go").click());
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  act(() => screen.getByRole("button", { name: "Close" }).click());
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
