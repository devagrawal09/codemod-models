import { expect } from 'chai';
describe('assert exceptions', () => {
  it('supports direct throw matchers', () => {
    expect(f).to.throw();
    expect(g).to.throw('invalid');
    expect(h).to.not.throw(/important/);
  });
});
