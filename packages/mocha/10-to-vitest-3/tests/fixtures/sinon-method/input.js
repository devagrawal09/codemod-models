import { stub as makeStub } from 'sinon';
describe('client', () => {
  it('replaces a method', () => {
    const replacement = makeStub(service, 'get');
    service.get();
    replacement.restore();
  });
});
