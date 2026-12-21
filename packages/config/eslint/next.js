import { defineConfig } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { baseConfig } from './base.js';

/** ESLint config for the Next.js web app. */
export function nextConfig({ tsconfigRootDir }) {
  return defineConfig([...nextVitals, ...nextTs, baseConfig({ tsconfigRootDir })]);
}
