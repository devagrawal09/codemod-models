// TODO(mocha-to-vitest): Review done callbacks, context/timeout, and indirect test callbacks.
import { describe, it } from 'mocha';
describe('callback', () => {
  it('signals completion', done => done());
});
