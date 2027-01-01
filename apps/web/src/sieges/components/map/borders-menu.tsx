import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Code, History, Landmark, Waypoints } from 'lucide-react';
import { BORDER_KINDS, type BorderKind, type BorderKinds } from '@/sieges/map/borders';
import { MenuSwitch } from '@/sieges/components/map/layers-menu';
import { Tip } from '@/sieges/components/tip';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface BordersMenuProps {
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  kinds: BorderKinds;
  onKindsChange: (kinds: BorderKinds) => void;
}

const ICONS: Record<BorderKind, ReactNode> = {
  node: <Waypoints />,
  territory: <Landmark />,
  old: <History />,
};

/** The button in the corner of the map: the borders of the game's files and which of them are drawn. */
function BordersMenu({ shown, onShownChange, kinds, onKindsChange }: BordersMenuProps) {
  const { t } = useTranslation();
  // The layer is on while anything of it is: followers of a map get that much from its owner.
  const isOn = (kind: BorderKind) => shown && kinds[kind];

  const toggle = (kind: BorderKind, visible: boolean) => {
    const next = { node: isOn('node'), territory: isOn('territory'), old: isOn('old') };
    next[kind] = visible;
    const any = BORDER_KINDS.some((other) => next[other]);
    // The last kind turned off only hides the layer: the choice is what a follower starts with.
    if (any) onKindsChange(next);
    onShownChange(any);
  };

  return (
    <Popover>
      <Tip content={t('borders')} side="right">
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              className="absolute bottom-2 left-2.5 z-10 bg-popover/90 shadow backdrop-blur"
              aria-label={t('borders')}
              aria-pressed={shown}
            />
          }
        >
          <Code className={shown ? 'text-primary' : undefined} />
        </PopoverTrigger>
      </Tip>
      <PopoverContent side="top" align="start" sideOffset={8} className="w-max gap-0 p-2">
        {BORDER_KINDS.map((kind) => (
          <MenuSwitch
            key={kind}
            icon={ICONS[kind]}
            label={t(`borders_${kind}`)}
            checked={isOn(kind)}
            onChange={(visible) => toggle(kind, visible)}
          />
        ))}
      </PopoverContent>
    </Popover>
  );
}

export { BordersMenu };
