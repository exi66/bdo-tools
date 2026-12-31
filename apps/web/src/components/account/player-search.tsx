'use client';

import { ClassIcon } from '@/components/class-name';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Missing } from '@/components/missing';
import { bodyClass, headClass, Panel, EmptyRow } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LeaderboardRow } from '@/lib/api/schemas';
import { useAttempt } from '@/lib/attempt';
import { classLabel } from '@/lib/game';
import type { Language } from '@/lib/i18n';

// On a phone the class is only its icon, before the name.
const COLUMNS = 'grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:grid-cols-[3.5rem_minmax(8rem,1fr)_10rem_7rem]';

type Props = {
  apiUrl: string;
  /** The region chosen in the header. */
  region: string;
  lng: Language;
  onFound: (count: number) => void;
  onClaim: (region: string, userNo: number) => void;
};

/** Finds oneself on the rank list by family name. */
export function PlayerSearch({ apiUrl, region, lng, onFound, onClaim }: Props) {
  const { t } = useTranslation();
  const attempt = useAttempt();
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<LeaderboardRow[] | null>(null);

  const show = (players: LeaderboardRow[] | null) => {
    setFound(players);
    onFound(players?.length ?? 0);
  };
  const find = async () => {
    const query = new URLSearchParams({
      region: `eq.${region}`,
      current: 'is.true',
      nickname: `ilike.*${search.trim().replace(/[*%]/g, '')}*`,
      order: 'place.asc',
      limit: '10',
    });
    const response = await attempt(() => fetch(`${apiUrl}/leaderboard?${query}`));
    if (response?.ok) show(z.array(LeaderboardRow).parse(await response.json()));
  };

  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">{t('account.claimTitle')}</h2>
        <form
          className="flex flex-wrap items-end gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void find();
          }}
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('common.search')}
            className="w-56"
          />
          <Button type="submit" disabled={search.trim().length < 2}>
            {t('account.find')}
          </Button>
        </form>
      </section>

      {found?.length === 0 && (
        <Panel className="min-w-0">
          <EmptyRow>{t('common.empty')}</EmptyRow>
        </Panel>
      )}
      {found && found.length > 0 && (
        <Panel className="min-w-0 sm:min-w-144">
          <div className={headClass(COLUMNS)}>
            <span className="text-center">{t('stats.place')}</span>
            <span className="text-left">{t('common.player')}</span>
            <span className="text-left max-sm:hidden">{t('common.class')}</span>
            <span />
          </div>
          {found.map((player) => (
            <div key={player.user_no} className={bodyClass(COLUMNS)}>
              <span className="text-center">{player.place}</span>
              <span className="flex items-center gap-1.5 text-left font-medium">
                {player.classes[0] && <ClassIcon classId={player.classes[0].class_id} className="sm:hidden" />}
                {player.nickname}
              </span>
              <span className="text-left max-sm:hidden">
                {player.classes[0] ? (
                  <span className="inline-flex items-center gap-1.5 align-middle">
                    <ClassIcon classId={player.classes[0].class_id} />
                    {classLabel(lng, player.classes[0].class_id)}
                  </span>
                ) : (
                  <Missing />
                )}
              </span>
              <span>
                <Button size="sm" onClick={() => onClaim(region, player.user_no)}>
                  {t('account.claim')}
                </Button>
              </span>
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}
