/* TODO(request-to-fetch): Skipped; .github/actions/legacy/action.yml runs.using permits Node below 18. Upgrade the target before using native fetch. */
const rp = require("request-promise");
module.exports = async () => await rp({ uri: "https://example.com/items", json: true });
