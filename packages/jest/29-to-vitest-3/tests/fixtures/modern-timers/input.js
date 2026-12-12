import { jest, afterEach } from "@jest/globals";
jest.useFakeTimers({advanceTimers: true, timerLimit: 500, now: 20});
jest.advanceTimersByTime(100);
afterEach(() => jest.useRealTimers());
