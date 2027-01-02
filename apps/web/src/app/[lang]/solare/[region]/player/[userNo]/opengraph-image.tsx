// The picture of a link to this page: the profile as a phone shows it, in tiles.
import { CLASS_ICONS } from '@/components/class-icons';
import { ImageResponse } from 'next/og';
import { fraction, percent } from '@/lib/format';
import { classLabel, stanceIcon } from '@/lib/game';
import { BACKGROUND, card, dataUrl, DIM, fonts, LOSS, MUTED, size, TEXT, WIN } from '@/lib/og';
import { getTranslation, regionOf } from '@/lib/server';
import { load, total } from '@/lib/player-data';

export { size, contentType } from '@/lib/og';
export const alt = 'bdo.exi.moe';

type Props = { params: Promise<{ region: string; userNo: string }> };

export default async function Image({ params }: Props) {
  const { region: slug, userNo } = await params;
  const region = regionOf(slug);
  const player = await load(region, userNo);
  const { lng, t } = await getTranslation();
  const { standing } = player;
  const main = standing?.classes[0];
  // A class added to the game has no art yet.
  const art = async (type: string, ...file: string[]) => dataUrl(type, ...file).catch(() => null);
  const portrait = main && (await art('image/png', 'portraits', `circle_${main.class_id}.png`));
  // As the site names a class: by the symbol of the stance, or of the class while none is chosen.
  const stance = main && stanceIcon(main.class_id, main.skill_branch);
  const symbol = stance && (await art('image/png', ...stance.slice(1).split('/')));
  const ClassSymbol = main && !stance ? CLASS_ICONS[main.class_id] : undefined;

  const deaths = total(player, 'avg_deaths');
  const rating = standing?.rating ?? player.totals[0]?.last_rating;
  const count = (value: number | undefined) => (value === undefined ? '—' : String(value));
  const rows = [
    [
      [t('stats.rating'), count(rating ?? undefined)],
      [t('stats.winRate'), standing?.win_rate == null ? '—' : percent(standing.win_rate)],
      ['K/D', player.totals.length ? fraction(total(player, 'avg_kills') / (deaths || 1)) : '—'],
    ],
    [
      ['W', count(standing?.wins)],
      ['D', count(standing?.draws)],
      ['L', count(standing?.losses)],
    ],
  ];

  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        width: '100%',
        height: '100%',
        padding: 40,
        background: BACKGROUND,
        color: TEXT,
        fontFamily: 'latin, cyrillic',
      }}
    >
      <div style={{ ...card, alignItems: 'center', gap: 36, height: 250, padding: '0 40px' }}>
        {standing && <div style={{ display: 'flex', fontSize: 80, fontWeight: 700 }}>{`#${standing.place}`}</div>}
        {/* oxlint-disable nextjs/no-img-element -- drawn into a picture, not shown by a browser */}
        {portrait && <img alt="" src={portrait} width={170} height={170} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', fontSize: 68, fontWeight: 700 }}>{player.nickname}</div>
          <div style={{ display: 'flex', fontSize: 32, color: MUTED }}>{`${region} · bdo.exi.moe`}</div>
          {main && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 32, color: MUTED }}>
              {symbol && <img alt="" src={symbol} width={36} height={44} />}
              {ClassSymbol && <ClassSymbol width={44} height={44} style={{ color: '#ffffff' }} />}
              <div style={{ display: 'flex' }}>{classLabel(lng, main.class_id)}</div>
            </div>
          )}
        </div>
      </div>
      {/* oxlint-enable nextjs/no-img-element */}
      {rows.map((row) => (
        <div key={row[0]![0]} style={{ display: 'flex', flex: 1, gap: 20 }}>
          {row.map(([label, value]) => (
            <div
              key={label}
              style={{ ...card, flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
            >
              <div style={{ display: 'flex', fontSize: 30, color: MUTED }}>{label}</div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 62,
                  color: value === '0' || value === '—' ? DIM : ({ W: WIN, L: LOSS }[label!] ?? TEXT),
                }}
              >
                {value}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>,
    { ...size, fonts: await fonts() },
  );
}
