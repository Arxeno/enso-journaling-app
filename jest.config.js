/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/src/**/*.test.ts', '<rootDir>/src/**/*.test.tsx'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Loads the plain JavaScript side of Reanimated and Worklets; there is no native side in tests.
  resolver: 'react-native-reanimated/jest/resolver',
  // jest-expo's own list, plus packages that ship untranspiled ESM (drizzle-orm, @noble/*, expo-router's standard-navigation).
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|drizzle-orm|@noble|standard-navigation))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
};
