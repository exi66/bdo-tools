import type { Metadata } from 'next';
import { ClassTable } from '@/components/class-table';
import { FilterForm } from '@/components/filter-form';
import { FilterSelect } from '@/components/filter-select';
import { getClassStats, getSeasons, runningSeason } from '@/lib/api';
import { REGION_KEY } from '@/lib/region';
import { env, getRegion, getTranslation } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslation()).t('nav.classes') };
}

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function ClassesPage({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const { t } = await getTranslation();
  const { regions } = env();
  const region = await getRegion(query.region);
  const seasons = await getSeasons(region);
  // An empty value stands for matches outside every season. By default: the season that is running now.
  const current = runningSeason(seasons);
  const season =
    query.season === '' ? null : (seasons.find((s) => s.season === query.season)?.season ?? current?.season ?? null);
  const rows = await getClassStats(region, season);

  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('titles.filter')}</h2>
        <FilterForm>
          <FilterSelect
            remember={REGION_KEY}
            name="region"
            label={t('common.region')}
            value={region}
            options={regions.map((r) => ({ value: r, label: r }))}
          />
          {seasons.length > 0 && (
            <FilterSelect
              name="season"
              label={t('common.season')}
              value={season}
              options={[
                ...seasons.map((s) => ({ value: s.season, label: s.season })),
                { value: null, label: t('common.noSeason') },
              ]}
            />
          )}
        </FilterForm>
      </section>
      {rows.length === 0 ? <p className="text-muted-foreground">{t('common.empty')}</p> : <ClassTable rows={rows} />}
    </>
  );
}
