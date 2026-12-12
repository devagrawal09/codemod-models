/* TODO(node-fetch-to-native): Node <18 allowed by .github/workflows/build.yml CI Node target; keep node-fetch. */
const f = require('node-fetch');
module.exports = url => f(url).then(r => r.json());
