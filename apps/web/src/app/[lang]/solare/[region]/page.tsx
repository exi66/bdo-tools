import { EmptyRow, Panel } from '@/components/panel';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { ClassIcon } from '@/components/class-name';
import { FilterForm, FilterInput } from '@/components/filter-form';
import { FilterSelect, MultiFilterSelect } from '@/components/filter-select';
import { Leaderboard } from '@/components/leaderboard';
import { finishedSeasons, getLeaderboard, getSeasons, runningSeason } from '@/lib/api';
import { CLASS_IDS, classLabel } from '@/lib/game';
import { getTranslation, regionOf } from '@/lib/server';

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: `${t('nav.leaderboard')} | ${t('nav.solare')}`, description: t('solare.description') };
}

type Props = { params: Promise<{ region: string }>; searchParams: Search };

export default async function LeaderboardPage({ params, searchParams }: Props) {
  const query = await searchParams;
  const { lng, t } = await getTranslation();
  const region = regionOf((await params).region);
  const chosen = [query.class ?? []].flat();
  const classIds = CLASS_IDS.filter((id) => chosen.includes(String(id)));
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 64) : '';
  const seasons = await getSeasons(region);
  const running = runningSeason(seasons);
  const finished = finishedSeasons(seasons);
  const season = finished.find((s) => s.season === query.season)?.season;
  const filter = { region, classIds, search, season };
  const { rows, total } = await getLeaderboard(filter);

  return (
    <>
      <PageHeader title={t('titles.ladder')} description={t('solare.top')} />
      <FilterForm>
        <FilterInput name="q" value={search} placeholder={t('common.search')} />
        <FilterSelect
          name="season"
          label={t('common.season')}
          value={season ?? null}
          options={[
            { value: null, label: running?.season ?? t('common.currentSeason') },
            ...finished.map((s) => ({ value: s.season, label: s.season })),
          ]}
        />
        <MultiFilterSelect
          name="class"
          label={t('common.class')}
          search={t('common.searchClass')}
          values={classIds.map(String)}
          options={CLASS_IDS.map((id) => ({
            value: String(id),
            label: classLabel(lng, id),
            icon: <ClassIcon classId={id} />,
          }))}
        />
      </FilterForm>
      {rows.length === 0 ? (
        <Panel className="min-w-0">
          <EmptyRow>{t('common.empty')}</EmptyRow>
        </Panel>
      ) : (
        // The key starts the list over when the filter changes.
        <Leaderboard
          key={`${region}/${season ?? ''}/${classIds.join()}/${search}`}
          filter={filter}
          initial={rows}
          total={total ?? rows.length}
        />
      )}
    </>
  );
}
