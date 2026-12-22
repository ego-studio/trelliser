import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: {
    ignorePatterns: ['**/dist/**', '**/node_modules/**', '**/drizzle/**'],
    options: {
      typeAware: false,
    },
    rules: {
      'no-console': 'off',
    },
  },
  fmt: {
    singleQuote: true,
    semi: true,
    trailingComma: 'all',
    printWidth: 100,
    ignorePatterns: ['**/dist/**', '**/node_modules/**', '**/drizzle/**', 'pnpm-lock.yaml'],
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
