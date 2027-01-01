import { useEffect, useState } from 'react';
import { watchViewers } from '@/sieges/app/cloud/presence';

/** How many others have one's own cloud map open; `mapId` is absent for any other map. */
export function useWatchers(mapId: string | undefined) {
  const [watchers, setWatchers] = useState<{ mapId: string; count: number } | null>(null);

  useEffect(() => {
    if (!mapId) return;
    const stop = watchViewers(mapId, (count) => setWatchers({ mapId, count }));
    return () => {
      stop();
      setWatchers(null);
    };
  }, [mapId]);

  return watchers && watchers.mapId === mapId ? watchers.count : 0;
}
