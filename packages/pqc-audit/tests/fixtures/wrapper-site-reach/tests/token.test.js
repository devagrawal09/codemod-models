import { issueForHarness } from "../src/app.js";

function checkToken(key) {
  return issueForHarness(key, "ES256");
}
