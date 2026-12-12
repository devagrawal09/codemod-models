// TODO(eslintrc-to-flat): computed or shared JavaScript configs must be migrated manually.
const shared = require('./shared');
module.exports = { ...shared, rules: { semi: 'error' } };
