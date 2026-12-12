import { describe, beforeAll as before, afterEach as cleanup, it } from "vitest";
describe('suite', () => {
  before(() => setup());
  cleanup(() => restore());
  it.skip('skip', () => {});
});
