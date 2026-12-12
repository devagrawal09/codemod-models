import { vi, afterEach } from "vitest";
vi.useFakeTimers({ shouldAdvanceTime: true, loopLimit: 500, now: 20 });
vi.advanceTimersByTime(100);
afterEach(() => vi.useRealTimers());
