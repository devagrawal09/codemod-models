/* TODO(request-to-fetch): Skipped; .github/workflows/checks.yaml CI Node target permits Node below 18. Upgrade the target before using native fetch. */
const rp = require("request-promise");
module.exports = async () => await rp({ uri: "https://example.com/items", json: true });
