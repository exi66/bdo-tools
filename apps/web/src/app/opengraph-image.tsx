// The picture of a link to any page without one of its own.
import { ImageResponse } from 'next/og';
import { BACKGROUND, card, fonts, MUTED, size, TEXT } from '@/lib/og';
import { getTranslation } from '@/lib/server';

export { size, contentType } from '@/lib/og';
export const alt = 'bdo-solare';

export default async function Image() {
  const { t } = await getTranslation();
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
      <div
        style={{ ...card, flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}
      >
        <div style={{ display: 'flex', fontSize: 110, fontWeight: 700 }}>{t('app.title')}</div>
        <div style={{ display: 'flex', fontSize: 34, color: MUTED }}>{t('app.description')}</div>
      </div>
    </div>,
    { ...size, fonts: await fonts() },
  );
}
