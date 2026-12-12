// TODO(mocha-to-vitest): Review Chai or Sinon used with a project already configured for another test runner.
const { expect } = require('chai');
describe('list', () => {
  it('is empty', () => { expect([].length).to.equal(0); });
});
