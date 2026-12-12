import { afterEach, expect, vi, test } from "vitest";
import { read } from "./peer";

vi.mock("./peer", () => ({ read: vi.fn() }));

afterEach(() => vi.useRealTimers());

test("mocked ESM binding and modern fake timers", () => {
  vi.useFakeTimers();
  const call = vi.fn();
  setTimeout(call, 15);
  vi.advanceTimersByTime(14);
  expect(call).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(call).toHaveBeenCalledTimes(1);
  expect(read()).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1);
});

test("existing external and inline snapshots", () => {
  expect({ mode: "sync", values: [1, 2] }).toMatchSnapshot();
  expect("ready").toMatchInlineSnapshot(`"ready"`);
});
