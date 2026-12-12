module.exports = {
  extends: ['plugin:react/recommended','standard'],
  plugins: ['react'],
  env: { browser: true },
  ignorePatterns: ['tmp.js','/out','vendor/','!vendor/keep.js','src/cache/'],
  overrides: [{ files: ['**/*.test.js'], excludedFiles: ['fixture.js'], env: {mocha: true}, rules: {'no-undef':'off'} }]
};
