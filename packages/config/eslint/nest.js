import { defineConfig } from 'eslint/config';
import globals from 'globals';
import { baseConfig } from './base.js';

/** ESLint config for the NestJS API and worker. */
export function nestConfig({ tsconfigRootDir }) {
  return defineConfig([
    baseConfig({ tsconfigRootDir }),
    {
      languageOptions: { globals: { ...globals.node } },
      rules: {
        // NestJS injects classes through constructor metadata, so these imports are runtime values.
        '@typescript-eslint/consistent-type-imports': 'off',
      },
    },
    {
      files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
      rules: { '@typescript-eslint/unbound-method': 'off' },
    },
  ]);
}
