import { defineConfig } from "vitest/config";

export default defineConfig({
  "test": {
    "globals": true,
    "environment": "jsdom",
    "setupFiles": [
      "./test/setup.js"
    ],
    "clearMocks": true,
    "include": [
      "test/**/*.test.js"
    ]
  }
});
