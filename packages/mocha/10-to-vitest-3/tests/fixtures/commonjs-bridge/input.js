'use strict';
const { expect } = require('chai');
const path = require('node:path');
describe('module', () => {
  it('still has local require', () => {
    expect(path.basename('/a/b')).to.equal('b');
  });
});
