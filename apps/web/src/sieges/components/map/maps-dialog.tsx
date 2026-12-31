import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CloudUpload, Copy, FileDown, Plus, Trash2 } from 'lucide-react';
import type { useCloud } from '@/sieges/hooks/use-cloud';
import type { useBoard } from '@/sieges/hooks/use-board';
import type { useMapImport } from '@/sieges/hooks/use-map-import';
import { loadImage, requireImage } from '@/sieges/app/cloud/images';
import { saveMapFile } from '@/sieges/app/save-map-file';
import { ImportSection } from '@/sieges/components/map/import-section';
import { isEmptyBoard } from '@/sieges/map/board';
import { MAX_MAP_TITLE_LENGTH } from '@/sieges/map/map-file';
import { CloudSection, MapActions, Section } from '@/sieges/components/map/cloud-section';
import { MapList, type MapAction } from '@/sieges/components/map/map-list';
import { ConfirmDialog } from '@/sieges/components/confirm-dialog';
import { Loader } from '@/sieges/components/loader';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DialogFrame } from '@/sieges/components/dialog-frame';
import { FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';

interface MapsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: ReturnType<typeof useBoard>;
  importer: ReturnType<typeof useMapImport>;
  cloud: ReturnType<typeof useCloud>;
}

function MapsDialog({ open, onOpenChange, board, importer, cloud }: MapsDialogProps) {
  const { t } = useTranslation();
  const [saveFailed, setSaveFailed] = useState(false);
  useErrorToast(saveFailed ? t('maps.save_error') : null);
  useErrorToast(cloud.error ? t(cloud.error) : null);
  const [saving, setSaving] = useState(false);
  /** Карта, про удаление которой спрашиваем; имя остаётся, пока окно закрывается. */
  const [deleting, setDeleting] = useState({ open: false, id: '', name: '', cloud: false });

  const name = (title: string) => title || t('maps.untitled');

  const reset = () => {
    setSaveFailed(false);
    cloud.clearError();
  };

  // Список на сервере мог измениться, пока окно было закрыто.
  const refresh = useEffectEvent(() => void cloud.refresh());
  useEffect(() => {
    if (open) refresh();
  }, [open]);

  const saveFile = async (id: string) => {
    setSaveFailed(false);
    setSaving(true);
    try {
      const source = await cloud.read(id);
      // В файле облачной карты должны быть все картинки; у локальной взять пропавшую неоткуда.
      const local = board.maps.some((map) => map.id === id);
      await saveMapFile(source.title, source.board, local ? loadImage : requireImage);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  /** У копии своей карты пометка в названии, чтобы отличить от оригинала; у чужой название остаётся. */
  const copyMap = (id: string) => {
    const own = !(id === board.mapId && board.readOnly);
    void cloud.copy(id, (title) =>
      (own ? t('maps.copy_title', { name: name(title) }) : title).slice(0, MAX_MAP_TITLE_LENGTH),
    );
  };

  const actions = (inCloud: boolean): MapAction[] => [
    {
      icon: Copy,
      hint: t('maps.copy'),
      label: (label) => t('maps.copy_one', { name: label }),
      run: copyMap,
    },
    {
      icon: FileDown,
      hint: t('maps.save_file'),
      label: (label) => t('maps.save_one', { name: label }),
      run: (id) => void saveFile(id),
    },
    {
      icon: Trash2,
      hint: t('delete'),
      label: (label) => t('maps.delete', { name: label }),
      run: (id, label) => setDeleting({ open: true, id, name: label, cloud: inCloud }),
    },
  ];
  const upload: MapAction = {
    icon: CloudUpload,
    hint: t('cloud.upload'),
    label: (label) => t('cloud.upload_one', { name: label }),
    run: (id) => void cloud.upload(id),
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Пока карта переезжает, окно держим: правки за это время пропали бы.
        if (!next && cloud.busy) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogFrame title={t('maps.title')}>
        <Section
          title={t('cloud.local')}
          aside={
            <Button variant="outline" size="xs" onClick={() => board.createMap()}>
              <Plus /> {t('maps.create')}
            </Button>
          }
        >
          <MapList
            // Пустая безымянная, заведённая на замену перенесённой или удалённой, в списке не нужна.
            items={board.maps
              .filter((map) => map.id === board.mapId || map.title || !isEmptyBoard(map))
              .map((map) => ({
                id: map.id,
                name: name(map.id === board.mapId ? board.title : map.title),
                current: map.id === board.mapId,
              }))}
            onOpen={board.openMap}
            actions={cloud.user?.canCreate ? [upload, ...actions(false)] : actions(false)}
            disabled={!!cloud.busy}
          />
        </Section>

        <CloudSection
          board={board}
          cloud={cloud}
          name={name}
          // Копия своей облачной создаётся в облаке: без права на это кнопки нет.
          actions={actions(true).filter((action) => cloud.user?.canCreate || action.icon !== Copy)}
        />

        <Separator />

        <div className="space-y-1">
          <FieldLabel htmlFor="map-title" className="text-muted-foreground">
            {board.readOnly ? t('cloud.read_only') : t('maps.name')}
          </FieldLabel>
          <Input
            id="map-title"
            placeholder={t('maps.untitled')}
            value={board.title}
            disabled={board.readOnly}
            maxLength={MAX_MAP_TITLE_LENGTH}
            onChange={(e) => board.renameMap(e.target.value)}
          />
        </div>

        <MapActions board={board} cloud={cloud} onCopy={copyMap} onSaveFile={(id) => void saveFile(id)} />

        {/* У локальной карты под названием ничего нет: вторая черта под чертой поля лишняя. */}
        {board.cloud && <Separator />}

        <ImportSection importer={importer} />

        {saving && <Loader label={t('loading.save')} />}
        {cloud.busy && <Loader label={t(cloud.busy)} />}
        {board.opening && <Loader label={t('loading.maps')} />}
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
      </DialogFrame>
    </Dialog>
  );
}

export { MapsDialog };
