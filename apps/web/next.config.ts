import path from 'node:path';
import type { NextConfig } from 'next';

// An imported SVG is a component. The symbols of the classes take the colour of the text, whatever they were drawn in.
const svgr = (options: object) => ({
  loaders: [{ loader: '@svgr/webpack', options: { dimensions: false, ...options } }],
  as: '*.js',
});
const svgo = (...plugins: object[]) => ({
  svgoConfig: {
    plugins: [
      {
        name: 'preset-default',
        params: { overrides: { inlineStyles: { onlyMatchedOnce: false }, removeViewBox: false } },
      },
      ...plugins,
    ],
  },
});

const config: NextConfig = {
  turbopack: {
    rules: {
      '*.svg': [
        // `?raw` gives the text of the file, for what is put together as HTML.
        { condition: { query: '?raw' }, type: 'text' },
        {
          condition: { all: [{ not: 'foreign' }, { not: { query: '?raw' } }, { path: /src\/assets\/classes\// }] },
          ...svgr(svgo({ name: 'convertStyleToAttrs' }, { name: 'convertColors', params: { currentColor: true } })),
        },
        {
          condition: {
            all: [{ not: 'foreign' }, { not: { query: '?raw' } }, { not: { path: /src\/assets\/classes\// } }],
          },
          ...svgr(svgo()),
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
