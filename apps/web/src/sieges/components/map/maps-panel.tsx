import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { toastError } from '@/lib/toast';
import { CloudUpload, Copy, FileDown, Link, Lock, Plus, Trash2, X } from 'lucide-react';
import type { useCloud } from '@/sieges/hooks/use-cloud';
import type { useBoard } from '@/sieges/hooks/use-board';
import type { useMapImport } from '@/sieges/hooks/use-map-import';
import { loadImage, requireImage } from '@/sieges/app/cloud/images';
import { saveMapFile } from '@/sieges/app/save-map-file';
import { ImportButton } from '@/sieges/components/map/import-section';
import { isEmptyBoard } from '@/sieges/map/board';
import { MAX_MAP_TITLE_LENGTH } from '@/sieges/map/map-file';
import { CloudAccount, CloudNotice } from '@/sieges/components/map/cloud-section';
import { MapList, type MapAction, type MapItem } from '@/sieges/components/map/map-list';
import { ConfirmDialog } from '@/sieges/components/confirm-dialog';
import { Loader } from '@/sieges/components/loader';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInput,
  useSidebar,
} from '@/components/ui/sidebar';

/** From how many other maps there is a search. */
const SEARCH_FROM = 6;

interface MapsPanelProps {
  board: ReturnType<typeof useBoard>;
  importer: ReturnType<typeof useMapImport>;
  cloud: ReturnType<typeof useCloud>;
}

/** «My maps»: the sidebar to the right of the map. */
function MapsPanel({ board, importer, cloud }: MapsPanelProps) {
  const { t, i18n } = useTranslation();
  const { isMobile, open: openDesktop, openMobile, toggleSidebar } = useSidebar();
  // Until the maps are read there is nothing to show or to make.
  const open = (isMobile ? openMobile : openDesktop) && !!board.mapId;
  const [saveFailed, setSaveFailed] = useState(false);
  useErrorToast(saveFailed ? t('maps.save_error') : null);
  useErrorToast(cloud.error ? t(cloud.error) : null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  /** The map whose removal is asked about; the name stays while the dialog closes. */
  const [deleting, setDeleting] = useState({ open: false, id: '', name: '', cloud: false });

  const [renaming, setRenaming] = useState(false);

  const name = (title: string) => title || t('maps.untitled');

  const close = () => {
    setSaveFailed(false);
    cloud.clearError();
    setSearch('');
    setRenaming(false);
    toggleSidebar();
  };

  // The list on the server may have changed while the panel was closed.
  const refresh = useEffectEvent(() => void cloud.refresh());
  useEffect(() => {
    if (open) refresh();
  }, [open]);

  const saveFile = async (id: string) => {
    setSaveFailed(false);
    setSaving(true);
    try {
      const source = await cloud.read(id);
      // The file of a cloud map must have every picture; a local map has nowhere to take a lost one from.
      const local = board.maps.some((map) => map.id === id);
      await saveMapFile(source.title, source.board, local ? loadImage : requireImage);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  /** A copy of one's own map is marked in its name, somebody else's keeps the name. */
  const copyMap = (id: string) => {
    const own = !(id === board.mapId && board.readOnly);
    void cloud.copy(id, (title) =>
      (own ? t('maps.copy_title', { name: name(title) }) : title).slice(0, MAX_MAP_TITLE_LENGTH),
    );
  };

  const actions = (inCloud: boolean): MapAction[] => {
    const canCreate = !!cloud.user?.canCreate;
    return [
      ...(!inCloud && canCreate
        ? [{ icon: CloudUpload, label: t('cloud.upload'), run: (id: string) => void cloud.upload(id) }]
        : []),
      // A copy of one's cloud map is made in the cloud: without the right to, there is no such item.
      ...(!inCloud || canCreate ? [{ icon: Copy, label: t('maps.copy'), run: copyMap }] : []),
      { icon: FileDown, label: t('maps.save_file'), run: (id) => void saveFile(id) },
      {
        icon: Trash2,
        label: t('delete'),
        destructive: true,
        run: (id, label) => setDeleting({ open: true, id, name: label, cloud: inCloud }),
      },
    ];
  };

  const copyLink = (id: string) => {
    const link = cloud.link(id);
    // Without a clipboard the link is shown, to be copied by hand.
    void navigator.clipboard.writeText(link).then(
      () => toast.success(t('cloud.copied')),
      () => toastError(link),
    );
  };
  const linkAction: MapAction = { icon: Link, label: t('cloud.copy_link'), run: copyLink };

  /** What only the map on the screen can do. */
  const own: MapAction[] = [];
  if (board.cloud) {
    const shared = board.cloud.visibility === 'link';
    if (shared) own.push(linkAction);
    own.push({
      icon: shared ? Lock : Link,
      label: t(shared ? 'cloud.unshare' : 'cloud.share'),
      run: () => void cloud.setVisibility(shared ? 'private' : 'link'),
    });
  }
  const renameRow = {
    editing: renaming,
    value: board.title,
    onStart: () => setRenaming(true),
    onChange: board.renameMap,
    onDone: () => setRenaming(false),
  };

  const date = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const searchable = board.maps.length + cloud.maps.length > SEARCH_FROM;
  const query = searchable ? search.trim().toLocaleLowerCase() : '';

  // One list: the maps of this browser, then the cloud ones. The icon and the second line tell them apart.
  const maps: MapItem[] = [
    ...board.maps
      // An empty unnamed map, made in place of a moved or removed one, is not worth listing.
      .filter((map) => map.id === board.mapId || map.title || !isEmptyBoard(map))
      .map((map) => {
        const active = map.id === board.mapId;
        return {
          id: map.id,
          name: name(active ? board.title : map.title),
          cloud: false,
          note: map.created
            ? `${t('cloud.local')} · ${t('maps.created', { date: date.format(map.created) })}`
            : t('cloud.local'),
          active,
          actions: active ? [...own, ...actions(false)] : actions(false),
          rename: active ? renameRow : undefined,
        };
      }),
    ...cloud.maps.map((map) => {
      const active = map.id === board.mapId;
      // The list is as old as the last refresh, the open map knows better.
      const shared = (active && board.cloud ? board.cloud.visibility : map.visibility) === 'link';
      const extra = active ? own : shared ? [linkAction] : [];
      return {
        id: map.id,
        name: name(active ? board.title : map.title),
        cloud: true,
        note: `${t('cloud.title')} · ${t(shared ? 'cloud.link' : 'cloud.private')}`,
        active,
        actions: [...extra, ...actions(true)],
        rename: active ? renameRow : undefined,
      };
    }),
  ];
  // Somebody else's map is not in the lists of one's own: it can only be copied and saved.
  if (board.readOnly && board.mapId) {
    const foreign = actions(true).filter((action) => action.icon === FileDown);
    foreign.unshift({ icon: Copy, label: t('maps.copy'), run: copyMap });
    maps.unshift({
      id: board.mapId,
      name: name(board.title),
      cloud: true,
      note: t('cloud.read_only'),
      active: true,
      actions: foreign,
    });
  }
  const found = maps.filter((map) => map.name.toLocaleLowerCase().includes(query));

  const openMap = (id: string) => {
    if (cloud.maps.some((map) => map.id === id)) cloud.open(id);
    else board.openMap(id);
  };

  // Somebody else's map is not in the list: it can only be copied and saved, from here.
  const foreign = actions(true).filter((action) => action.icon === FileDown);
  if (board.readOnly) foreign.unshift({ icon: Copy, label: t('maps.copy'), run: copyMap });

  const busy = saving ? t('loading.save') : cloud.busy ? t(cloud.busy) : null;

  return (
    <>
      {/* The site has a header above: the sidebar is as tall as the map, not as the window. */}
      <Sidebar side="right" className="absolute h-full">
        <SidebarHeader className="gap-0 border-b p-0">
          <div className="flex items-center py-1 pr-1 pl-3">
            <h2 className="mr-auto truncate text-sm font-semibold">{t('maps.title')}</h2>
            <Button variant="ghost" size="icon-xs" aria-label={t('close')} onClick={close}>
              <X />
            </Button>
          </div>
          {/* In the header, so it stays in place while the list scrolls. */}
          {searchable && (
            <div className="px-2 pb-2">
              <SidebarInput
                type="search"
                aria-label={t('maps.search')}
                placeholder={t('maps.search')}
                className="px-3"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </SidebarHeader>
        <SidebarContent className="gap-0">
          <SidebarGroup className="pb-0">
            <SidebarGroupContent>
              <MapList items={found} onOpen={openMap} disabled={!!cloud.busy} />
              {query && !found.length && <p className="px-3 text-xs text-muted-foreground">{t('maps.nothing')}</p>}
            </SidebarGroupContent>
          </SidebarGroup>
          {/* Right after the last map, and at the bottom edge once the list is longer than the sidebar. */}
          <div className="sticky bottom-0 z-10 flex flex-wrap gap-1 bg-sidebar p-2">
            <Button variant="outline" size="sm" className="flex-1" onClick={() => board.createMap()}>
              <Plus /> {t('maps.new')}
            </Button>
            <ImportButton importer={importer} />
          </div>
          {cloud.user && !cloud.user.canCreate && (
            <div className="px-2 pb-2">
              <CloudNotice />
            </div>
          )}
        </SidebarContent>
        <SidebarFooter className="border-t px-5">
          <CloudAccount cloud={cloud} />
        </SidebarFooter>
      </Sidebar>
      {busy && (
        // Over the whole map: edits made while a map moves would be lost. The role keeps the hotkeys off.
        <div role="dialog" aria-label={busy} tabIndex={-1} ref={(node) => node?.focus()}>
          <Loader label={busy} />
        </div>
      )}
      <ConfirmDialog
        open={deleting.open}
        text={t(deleting.cloud ? 'cloud.delete_confirm' : 'maps.delete_confirm', { name: deleting.name })}
        confirmLabel={t('delete')}
        onConfirm={() => {
          if (deleting.cloud) void cloud.remove(deleting.id);
          else board.deleteMap(deleting.id);
          setDeleting((d) => ({ ...d, open: false }));
        }}
        onCancel={() => setDeleting((d) => ({ ...d, open: false }))}
      />
    </>
  );
}

export { MapsPanel };
