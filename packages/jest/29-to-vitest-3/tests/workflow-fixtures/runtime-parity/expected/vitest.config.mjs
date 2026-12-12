import { defineConfig } from "vitest/config";

export default defineConfig({
  "test": {
    "globals": true,
    "sequence": {
      "hooks": "list"
    },
    "hookTimeout": 5000,
    "environment": "node",
    "snapshotFormat": {
      "escapeString": false,
      "printBasicPrototype": false
    },
    "include": [
      "**/__tests__/**/*.{js,jsx,cjs,cjsx,mjs,mjsx,ts,tsx,cts,ctsx,mts,mtsx}",
      "**/?(*.)+(spec|test).{js,jsx,cjs,cjsx,mjs,mjsx,ts,tsx,cts,ctsx,mts,mtsx}"
    ]
  }
});
