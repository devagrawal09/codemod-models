import { defineConfig } from "vitest/config";

export default defineConfig({
  "test": {
    "globals": true,
    "sequence": {
      "hooks": "list"
    },
    "hookTimeout": 5000,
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
