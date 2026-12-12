import { expect as check } from 'chai';
describe('equality', () => {
  it('compares', () => {
    check(message()).to.equal('ok');
    check(-0).to.equal(0);
    check(a).to.not.equal(b);
  });
});
