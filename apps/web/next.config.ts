import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  turbopack: {
    rules: {
      // An imported SVG is a component; with `?raw` it is the text of the file, for what is put together as HTML.
      '*.svg': [
        { condition: { query: '?raw' }, type: 'text' },
        {
          condition: { all: [{ not: 'foreign' }, { not: { query: '?raw' } }] },
          loaders: ['./svg-loader.mjs'],
          as: '*.jsx',
        },
      ],
    },
  },
  output: 'standalone',
  // The badge of the dev server sits on the button in the corner of the siege map.
  devIndicators: false,
  // The lockfile of the workspace is two levels up.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
};

export default config;
