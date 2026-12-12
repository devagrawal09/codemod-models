import { afterEach, expect, jest, test } from "@jest/globals";
import { read } from "./peer";

jest.mock("./peer", () => ({ read: jest.fn() }));

afterEach(() => jest.useRealTimers());

test("mocked ESM binding and modern fake timers", () => {
  jest.useFakeTimers();
  const call = jest.fn();
  setTimeout(call, 15);
  jest.advanceTimersByTime(14);
  expect(call).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(call).toHaveBeenCalledTimes(1);
  expect(read()).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(1);
});

test("existing external and inline snapshots", () => {
  expect({ mode: "sync", values: [1, 2] }).toMatchSnapshot();
  expect("ready").toMatchInlineSnapshot(`"ready"`);
});
