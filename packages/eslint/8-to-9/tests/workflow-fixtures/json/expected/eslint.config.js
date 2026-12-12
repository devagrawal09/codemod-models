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
      "es6": true
    },
    "rules": {
      "semi": "error"
    }
  }),
];
