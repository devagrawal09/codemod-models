// Legacy comment: Retain project rules.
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
    "extends": "eslint:recommended",
    "env": {
      "node": true,
      "es2022": true
    },
    "rules": {
      "no-unused-vars": "warn"
    }
  }),
];
