import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { LocalTime } from '@/components/local-time';
import { bodyClass, headClass, Panel, EmptyRow } from '@/components/panel';
import { getGuildHoldings } from '@/lib/api';
import { getTranslation, regionOf } from '@/lib/server';

type Props = { params: Promise<{ region: string }> };

/** The territories and the game's region keys of their castles. */
const TERRITORIES = [
  { key: 5, name: 'balenos', color: '#2a4149', banner: '/territories/balenos.png' },
  { key: 32, name: 'serendia', color: '#4a3b20', banner: null },
  { key: 77, name: 'calpheon', color: '#601413', banner: '/territories/calpheon.png' },
  { key: 202, name: 'mediah', color: '#283a30', banner: '/territories/mediah.png' },
  { key: 229, name: 'valencia', color: '#302533', banner: '/territories/valencia.png' },
] as const;

const COLUMNS = 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem]';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.overview')} | ${t('nav.sieges')}`, description: t('sieges.description') };
}

export default async function SiegesPage({ params }: Props) {
  const { lng, t } = await getTranslation();
  const region = regionOf((await params).region);
  const guilds = await getGuildHoldings(region);
  const withNode = guilds.filter((guild) => guild.nodes > 0);
  const fetched = guilds[0]?.fetched_at;

  return (
    <>
      <PageHeader title={t('nav.sieges')} description={t('sieges.description')} />
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('sieges.owners')}</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {TERRITORIES.map((territory) => {
            const owner = guilds.find((guild) => guild.territories.includes(territory.key));
            return (
              <li
                key={territory.key}
                className="flex items-center gap-3 p-3 text-white"
                style={{ backgroundColor: territory.color }}
              >
                {territory.banner ? (
                  // eslint-disable-next-line @next/next/no-img-element -- A small file of the site's own.
                  <img src={territory.banner} alt="" className="h-14 w-10 object-contain" />
                ) : (
                  <span aria-hidden className="h-14 w-10" />
                )}
                <span className="min-w-0">
                  <span className="block text-base font-medium">{t(`territory.${territory.name}`)}</span>
                  <span className="block truncate text-white/70">{owner?.name ?? t('sieges.free')}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <Panel
        title={t('sieges.withNode')}
        note={
          fetched && (
            <>
              {t('sieges.fetched')} <LocalTime value={fetched} lng={lng} />
            </>
          )
        }
        className="min-w-0"
      >
        <div className={headClass(COLUMNS)}>
          <span className="text-left">{t('sieges.guild')}</span>
          <span className="text-left">{t('sieges.master')}</span>
          <span>{t('sieges.members')}</span>
        </div>
        {withNode.length === 0 && <EmptyRow>{t('common.empty')}</EmptyRow>}
        {withNode.map((guild) => (
          <div key={guild.name} className={bodyClass(COLUMNS)}>
            <span className="truncate text-left font-medium">{guild.name}</span>
            <span className="truncate text-left">{guild.master}</span>
            <span>{guild.members}</span>
          </div>
        ))}
      </Panel>
    </>
  );
}
