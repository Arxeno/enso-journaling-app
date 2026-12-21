// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Generated or native output.
    ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*', 'drizzle/migrations.js'],
  },
]);
