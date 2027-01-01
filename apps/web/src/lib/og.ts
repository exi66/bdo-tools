// What the pictures of links are drawn with (the opengraph-image files).
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// The dark theme of the site; the image renderer knows nothing of its CSS.
export const BACKGROUND = '#0a0a0a';
export const TEXT = '#fafafa';
export const MUTED = '#a3a3a3';
export const DIM = '#5c5c5c';
/** `--win` and `--loss` of the dark theme. */
export const WIN = '#6fb7ff';
export const LOSS = '#ff6257';
/** --brand-text-1 and --brand-text-2 of the dark theme. */
export const BRAND_GRADIENT = 'linear-gradient(100deg, #f472d0, #99c0fa)';
export const card = { display: 'flex', background: '#1f1f1f', border: '2px solid #333333' } as const;

// The server runs in the site's directory, so `public` is beside it.
const asset = (...file: string[]) => readFile(path.join(process.cwd(), 'public', ...file));

export const dataUrl = async (type: string, ...file: string[]) =>
  `data:${type};base64,${(await asset(...file)).toString('base64')}`;

/** Latin and Cyrillic are separate files; the renderer takes each letter from whichever has it. */
export const fonts = () =>
  Promise.all(
    (['latin', 'cyrillic'] as const).flatMap((subset) =>
      ([400, 700] as const).map(async (weight) => ({
        name: subset,
        weight,
        data: await asset('fonts', `geist-mono-${subset}-${weight}-normal.woff`),
      })),
    ),
  );
