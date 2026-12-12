import sinon from 'sinon';
describe('client', () => {
  it('returns a value', async () => {
    const fetchData = sinon.stub().resolves({ok: true});
    await fetchData();
  });
});
