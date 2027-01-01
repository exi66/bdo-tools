import { ClassName, ClassPortrait } from '@/components/class-name';
import { DimZero } from '@/components/dim-zero';
import { KillRatio } from '@/components/kill-ratio';
import { Missing } from '@/components/missing';
import { TierIcon } from '@/components/tier-icon';
import { percent } from '@/lib/format';
import { total, type Player } from '@/lib/player-data';
import { getTranslation } from '@/lib/server';
import { cn } from '@/lib/utils';

/** A number of the profile: a card of its own on a phone, a column of the row on a wide screen. */
const STAT = 'border bg-muted px-2 py-3 text-center sm:border-0 sm:bg-transparent sm:p-0 sm:text-right';

/** Who the player is and how they stand now. */
export async function PlayerSummary({ player, region }: { player: Player; region: string }) {
  const { lng, t } = await getTranslation();
  const { standing } = player;
  const className = (c: { class_id: number; skill_branch: number }) => (
    <ClassName lng={lng} classId={c.class_id} branch={c.skill_branch} />
  );
  const rating = standing?.rating ?? player.totals[0]?.last_rating;
  return (
    <section className="flex flex-col gap-2">
      {/* Separate boxes on a phone; `contents` puts their parts back into one row on a wide screen. */}
      <div className="flex flex-col gap-2 tabular-nums sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-8 sm:gap-y-3 sm:border sm:bg-muted sm:px-4 sm:py-5">
        <div className="flex items-center gap-4 border bg-muted p-4 sm:contents">
          {standing && <span className="text-2xl font-bold sm:text-4xl">#{standing.place}</span>}
          {standing?.classes[0] && (
            <ClassPortrait classId={standing.classes[0].class_id} className="size-14 sm:-mr-4 sm:size-16" />
          )}
          <div className="mr-auto min-w-0">
            <h1 className="text-2xl font-bold break-words">{player.nickname}</h1>
            <p className="text-muted-foreground">
              {region}
              {standing?.classes[0] && (
                <>
                  <span className="max-sm:hidden"> · </span>
                  <span className="max-sm:block">{className(standing.classes[0])}</span>
                </>
              )}
            </p>
          </div>
        </div>
        {/* A card for each number on a phone: rating, win rate and K/D above, W, D, L below. */}
        <div className="grid grid-cols-3 gap-2 sm:contents">
          {standing && (
            <>
              {[
                [
                  t('stats.winRate'),
                  standing.win_rate === null ? <Missing /> : percent(standing.win_rate),
                  'max-sm:order-2',
                ],
                ['W', <DimZero key="wins" value={standing.wins} />, 'max-sm:order-4 sm:-ml-5 sm:w-14', 'text-win'],
                ['D', <DimZero key="draws" value={standing.draws} />, 'max-sm:order-5 sm:-ml-5 sm:w-14'],
                ['L', <DimZero key="losses" value={standing.losses} />, 'max-sm:order-6 sm:-ml-5 sm:w-14', 'text-loss'],
              ].map(([label, value, place, color]) => (
                <div key={String(label)} className={cn(STAT, String(place))}>
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className={cn('text-lg', color as string | undefined)}>{value}</div>
                </div>
              ))}
            </>
          )}
          <div className={cn(STAT, 'max-sm:order-3')}>
            <div className="text-xs text-muted-foreground">K/D</div>
            <div className="flex justify-center text-lg sm:justify-end">
              {player.totals.length ? (
                <KillRatio
                  kills={total(player, 'avg_kills')}
                  deaths={total(player, 'avg_deaths')}
                  flawless={t('stats.flawless')}
                />
              ) : (
                <Missing />
              )}
            </div>
          </div>
          <div className={cn(STAT, 'max-sm:order-1')}>
            <div className="text-xs text-muted-foreground">{t('stats.rating')}</div>
            <div className="flex h-9 items-center justify-center gap-1.5 text-lg font-semibold sm:justify-end sm:text-3xl">
              {rating === null || rating === undefined ? (
                <Missing />
              ) : (
                <>
                  <TierIcon rating={rating} place={standing?.place} className="size-7 sm:size-10" />
                  {rating}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
