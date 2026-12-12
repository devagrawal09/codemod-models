// TODO(mocha-to-vitest): Review teardown order: Mocha and Vitest have different default hook ordering.
import { describe, after, it } from 'mocha';
describe('hooks', () => {
  after(() => stop());
  after(() => clear());
  it('works', () => {});
});
