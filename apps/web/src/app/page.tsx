import { ClassIcon } from '@/components/class-name';
import { FilterForm, FilterInput } from '@/components/filter-form';
import { FilterSelect, MultiFilterSelect } from '@/components/filter-select';
import { Leaderboard } from '@/components/leaderboard';
import { finishedSeasons, getLeaderboard, getSeasons, runningSeason } from '@/lib/api';
import { CLASS_IDS, classLabel } from '@/lib/game';
import { REGION_KEY } from '@/lib/region';
import { env, getRegion, getTranslation } from '@/lib/server';

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function LeaderboardPage({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const { lng, t } = await getTranslation();
  const { regions } = env();
  const region = await getRegion(query.region);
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
            placeholder={t('common.allClasses')}
            values={classIds.map(String)}
            options={CLASS_IDS.map((id) => ({
              value: String(id),
              label: classLabel(lng, id),
              icon: <ClassIcon classId={id} />,
            }))}
          />
          <FilterInput name="q" value={search} placeholder={t('common.search')} />
        </FilterForm>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('titles.ladder')}</h2>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t('common.empty')}</p>
        ) : (
          // The key starts the list over when the filter changes.
          <Leaderboard
            key={`${region}/${season ?? ''}/${classIds.join()}/${search}`}
            filter={filter}
            initial={rows}
            total={total ?? rows.length}
          />
        )}
      </section>
    </>
  );
}
