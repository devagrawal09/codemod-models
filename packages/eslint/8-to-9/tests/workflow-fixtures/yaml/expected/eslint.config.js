const { FlatCompat } = require("@eslint/eslintrc");
const js = require("@eslint/js");

const baseDirectory = __dirname;
const compat = new FlatCompat({
  baseDirectory,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

module.exports = [
  { ignores: ["**/.*","eslint.config.js"] },
  { languageOptions: { ecmaVersion: 5, sourceType: "script" } },
  ...compat.config({
    "env": {
      "node": true,
      "es2022": true
    },
    "extends": [
      "eslint:recommended"
    ],
    "rules": {
      "no-restricted-globals": [
        "error",
        {
          "name": "Buffer",
          "message": "Use `import { Buffer } from \"node:buffer\"`."
        }
      ]
    }
  }),
];
