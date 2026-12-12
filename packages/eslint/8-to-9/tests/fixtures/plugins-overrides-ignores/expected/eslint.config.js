const { FlatCompat } = require("@eslint/eslintrc");
const js = require("@eslint/js");

const baseDirectory = __dirname;
const compat = new FlatCompat({
  baseDirectory,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

module.exports = [
  { ignores: ["**/.*","eslint.config.js","**/tmp.js","out","**/vendor/","!vendor/keep.js","src/cache/","cache","**/*.min.js"] },
  { languageOptions: { ecmaVersion: 5, sourceType: "script" } },
  ...compat.config({
    "extends": [
      "plugin:react/recommended",
      "standard"
    ],
    "plugins": [
      "react"
    ],
    "env": {
      "browser": true
    },
    "overrides": [
      {
        "files": [
          "**/*.test.js"
        ],
        "excludedFiles": [
          "fixture.js"
        ],
        "env": {
          "mocha": true
        },
        "rules": {
          "no-undef": "off"
        }
      }
    ]
  }),
];
