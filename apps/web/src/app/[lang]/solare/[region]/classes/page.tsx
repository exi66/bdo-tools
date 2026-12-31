import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { ClassTable } from '@/components/class-table';
import { FilterForm } from '@/components/filter-form';
import { FilterSelect } from '@/components/filter-select';
import { getClassStats, getSeasons, runningSeason } from '@/lib/api';
import { getTranslation, regionOf } from '@/lib/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.classes')} | ${t('nav.solare')}`, description: t('solare.classes') };
}

type Search = Promise<Record<string, string | string[] | undefined>>;

type Props = { params: Promise<{ region: string }>; searchParams: Search };

export default async function ClassesPage({ params, searchParams }: Props) {
  const query = await searchParams;
  const { t } = await getTranslation();
  const region = regionOf((await params).region);
  const seasons = await getSeasons(region);
  // An empty value stands for matches outside every season. By default: the season that is running now.
  const current = runningSeason(seasons);
  const season =
    query.season === '' ? null : (seasons.find((s) => s.season === query.season)?.season ?? current?.season ?? null);
  const rows = await getClassStats(region, season);

  const filter = seasons.length > 0 && (
    <FilterForm>
      <FilterSelect
        name="season"
        label={t('common.season')}
        value={season}
        options={[
          ...seasons.map((s) => ({ value: s.season, label: s.season })),
          { value: null, label: t('common.noSeason') },
        ]}
      />
    </FilterForm>
  );

  return (
    <>
      <PageHeader title={t('titles.classes')} description={t('solare.classes')} />
      {filter}
      <ClassTable rows={rows} />
    </>
  );
}
