import { vi } from "vitest";
test("timers", () => { vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 25 }); });
