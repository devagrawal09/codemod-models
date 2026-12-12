import { expect } from 'chai';
describe('messages', () => {
  it('checks values', () => {
    expect(a).to.be.true;
    expect(b).to.be.undefined;
    expect(c).to.exist;
    expect(d).not.to.exist;
    expect(values).to.have.lengthOf(2);
    expect('ab').to.include('a');
    expect(input).to.match(/a/);
    expect(config).to.deep.equal({a: [1]});
  });
});
