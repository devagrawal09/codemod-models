// TODO(mocha-to-vitest): Review done callbacks, context/timeout, and indirect test callbacks.
import { it } from 'mocha';
it('times out', function () { this.timeout(2000); });
