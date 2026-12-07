import { issue } from "../lib/issue.js";

// Calls the depth-2 wrapper. This function is not itself summarized (cap is 2).
export function again(payload, key) {
  return issue(payload, key, "PS256");
}
