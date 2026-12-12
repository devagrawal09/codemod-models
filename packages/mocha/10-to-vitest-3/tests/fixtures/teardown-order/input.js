import { describe, after, it } from 'mocha';
describe('hooks', () => {
  after(() => stop());
  after(() => clear());
  it('works', () => {});
});
