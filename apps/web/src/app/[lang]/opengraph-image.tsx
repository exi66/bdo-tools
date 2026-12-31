// The picture of a link to any page without one of its own.
import { ImageResponse } from 'next/og';
import { BRAND_LOGO } from '@/components/brand-logo';
import { BACKGROUND, BRAND_GRADIENT, card, dataUrl, fonts, size, TEXT } from '@/lib/og';
import { getTranslation } from '@/lib/server';

export { size, contentType } from '@/lib/og';
export const alt = 'bdo.exi.moe';

export default async function Image() {
  const { t } = await getTranslation();
  const logo = await dataUrl('image/svg+xml', 'brand', 'logo.svg');
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        padding: 40,
        background: BACKGROUND,
        color: TEXT,
        fontFamily: 'latin, cyrillic',
      }}
    >
      <div style={{ ...card, flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* The mark, and under its right half whom the site is for. */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 12, width: 800 }}>
          {/* oxlint-disable-next-line nextjs/no-img-element -- drawn into a picture, not shown by a browser */}
          <img alt="" src={logo} width={800} height={Math.round((800 * BRAND_LOGO.height) / BRAND_LOGO.width)} />
          <div
            style={{
              display: 'flex',
              fontSize: 30,
              fontWeight: 700,
              backgroundImage: BRAND_GRADIENT,
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {t('app.tagline')}
          </div>
        </div>
      </div>
    </div>,
    { ...size, fonts: await fonts() },
  );
}
