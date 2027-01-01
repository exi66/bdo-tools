import { Cloud, Ellipsis, Monitor, Pencil, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tip } from '@/sieges/components/tip';
import { SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { MAX_MAP_TITLE_LENGTH } from '@/sieges/map/map-file';

export interface MapAction {
  icon: LucideIcon;
  label: string;
  destructive?: boolean;
  run: (id: string, name: string) => void;
}

export interface MapItem {
  id: string;
  name: string;
  cloud: boolean;
  /** Others who have it open now: a green dot on its icon. */
  watchers?: number;
  /** Second line: where the map is, when it was made or who sees it. */
  note: string;
  /** The one on the screen. */
  active: boolean;
  actions: MapAction[];
  /** A pencil after the name; while editing, a field is in place of the row. */
  rename?: {
    editing: boolean;
    value: string;
    onStart: () => void;
    onChange: (value: string) => void;
    onDone: () => void;
  };
}

interface MapListProps {
  items: MapItem[];
  onOpen: (id: string) => void;
  disabled?: boolean;
}

/** Maps to switch to: a click on one opens it, «⋯» has the rest. */
function MapList({ items, onOpen, disabled }: MapListProps) {
  const { t } = useTranslation();

  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.id}>
          <SidebarMenuButton
            size="lg"
            className="h-auto gap-3 py-1.5"
            // The map with a pencil is the open one: there is nothing to open, and a button cannot hold another.
            render={item.rename ? <div /> : undefined}
            isActive={item.active}
            aria-current={item.active}
            onClick={item.rename ? undefined : () => onOpen(item.id)}
          >
            {item.watchers ? (
              <Tip content={t('cloud.watching', { count: item.watchers })} side="left">
                <span
                  role="img"
                  aria-label={t('cloud.watching', { count: item.watchers })}
                  className="relative shrink-0"
                >
                  <Cloud className="size-4" />
                  <span className="absolute -right-1 -bottom-0.5 size-2 rounded-full bg-green-500 ring-2 ring-sidebar" />
                </span>
              </Tip>
            ) : item.cloud ? (
              <Cloud />
            ) : (
              <Monitor />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              {item.rename?.editing ? (
                // As high as the name it stands in for, so that the row does not move.
                <Input
                  autoFocus
                  aria-label={t('maps.name')}
                  placeholder={t('maps.untitled')}
                  value={item.rename.value}
                  maxLength={MAX_MAP_TITLE_LENGTH}
                  // No border: even one line under it takes a pixel and moves the text. The line is a shadow.
                  className="h-5 rounded-none border-0 p-0 text-sm leading-5 shadow-[0_1px_0_var(--ring)] focus-visible:ring-0 md:text-sm"
                  onFocus={(e) => {
                    // Selected backwards: a long name stays at its start instead of scrolling to its end.
                    const input = e.currentTarget;
                    input.setSelectionRange(0, input.value.length, 'backward');
                    input.scrollLeft = 0;
                  }}
                  onChange={(e) => item.rename?.onChange(e.target.value)}
                  onBlur={item.rename.onDone}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== 'Escape') return;
                    // Escape would close the sidebar's drawer on a phone.
                    e.stopPropagation();
                    item.rename?.onDone();
                  }}
                />
              ) : (
                <span className="flex h-5 items-center gap-1">
                  <span className="truncate">{item.name}</span>
                  {item.rename && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="size-5 shrink-0"
                      aria-label={t('maps.rename', { name: item.name })}
                      onClick={item.rename.onStart}
                    >
                      <Pencil />
                    </Button>
                  )}
                </span>
              )}
              <span className="truncate text-xs text-muted-foreground">{item.note}</span>
            </span>
          </SidebarMenuButton>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={disabled}
              render={
                <SidebarMenuAction
                  // In the middle of the two lines: the component places it by the height of a one-size row.
                  className="top-1/2 -translate-y-1/2 peer-data-[size=lg]/menu-button:top-1/2"
                  aria-label={t('maps.actions', { name: item.name })}
                />
              }
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto">
              {item.actions.map(({ icon: Icon, label, destructive, run }) => (
                <DropdownMenuItem
                  key={label}
                  variant={destructive ? 'destructive' : 'default'}
                  onClick={() => run(item.id, item.name)}
                >
                  <Icon /> {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export { MapList };
