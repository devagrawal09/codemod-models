import { expect } from 'chai';
import sinon from 'sinon';
import assert from 'node:assert/strict';

describe('runner migration', () => {
  let service;
  beforeEach(() => {
    service = { get: () => 'original' };
  });
  afterEach(() => {
    service = null;
  });

  it('retains strict-equality and ordinary assertion behavior', () => {
    expect(-0).to.equal(0);
    expect(NaN).to.not.equal(NaN);
    expect({ items: [1] }).to.deep.equal({ items: [1] });
    expect([1, 2]).to.have.lengthOf(2);
    expect('test suite').to.include('suite');
    expect('TODO: test').to.match(/test$/);
    expect(null).not.to.exist;
    expect(() => { throw new Error('invalid input'); }).to.throw('invalid');
  });

  it('keeps equivalent mock values', async () => {
    const read = sinon.stub().resolves({ ok: true });
    assert.deepEqual(await read(), { ok: true });
    const replacement = sinon.stub(service, 'get');
    assert.equal(service.get(), undefined);
    replacement.restore();
    assert.equal(service.get(), 'original');
  });
});
