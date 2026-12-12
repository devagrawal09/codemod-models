// TODO(mocha-to-vitest): Review unsupported Chai assertion or chained matcher.
import { describe, it } from 'mocha';
import { expect } from 'chai';
describe('mixed', () => {
  it('does not split', () => {
    expect(a).to.be.true;
    expect(fn).to.throw(RangeError, 'bad');
  });
});
