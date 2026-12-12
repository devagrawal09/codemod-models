import { describe, it, before, afterEach as cleanup } from 'mocha';
describe('suite', () => {
  before(() => setup());
  cleanup(() => restore());
  it.skip('skip', () => {});
});
