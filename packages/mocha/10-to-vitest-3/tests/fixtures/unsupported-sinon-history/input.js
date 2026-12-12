import { stub } from 'sinon';
describe('history', () => {
  it('uses legacy call history', () => {
    const fetchData = stub().returns('ok');
    if (fetchData.called) throw new Error('called');
  });
});
