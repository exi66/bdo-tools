import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  // The badge of the dev server sits on the button in the corner of the siege map.
  devIndicators: false,
  // The lockfile of the workspace is two levels up.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
};

export default config;
