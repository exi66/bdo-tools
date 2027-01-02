import { Trans, useTranslation } from 'react-i18next';
import { Dialog } from '@/components/ui/dialog';
import { KeysFrame, type KeyRow } from '@/components/keys-frame';
import { Kbd } from '@/components/ui/kbd';
import { DRAW_TOOLS } from '@/sieges/components/map/draw-tools';

/** Что сейчас можно: править свою карту, смотреть чужую или смотреть за автором, ничего не трогая. */
export type HotkeysMode = 'edit' | 'view' | 'stream';

interface HotkeysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: HotkeysMode;
}

/** Только те клавиши и жесты, что сейчас работают. */
function HotkeysDialog({ open, onOpenChange, mode }: HotkeysDialogProps) {
  const { t } = useTranslation();
  const edit = mode === 'edit';
  const pasteMap: KeyRow = [t('hotkeys.paste_map'), ['Ctrl', 'V']];
  const always: KeyRow[] = [
    [t('hotkeys.theme'), ['D']],
    [t('hotkeys.help'), ['?']],
  ];
  const actions: KeyRow[] = edit
    ? [
        [t('draw.undo'), ['Ctrl', 'Z']],
        [t('draw.redo'), ['Ctrl', 'Y']],
        pasteMap,
        [t('hotkeys.size'), ['[', ']']],
        [t('draw.pan'), ['Esc']],
        ...always,
      ]
    : [pasteMap, ...always];
  const zoom: KeyRow = [t('hotkeys.zoom'), [t('hotkeys.keys.wheel')]];
  const openCard: KeyRow = [t('hotkeys.open_card'), [t('hotkeys.keys.left')]];
  const mouse: KeyRow[] = edit
    ? [
        zoom,
        [t('hotkeys.middle_pan'), [t('hotkeys.keys.middle')]],
        openCard,
        [t('hotkeys.edit_marker'), [t('hotkeys.keys.right')]],
      ]
    : mode === 'view'
      ? [zoom, openCard]
      : [];

  const sections: [string, KeyRow[]][] = [
    [t('hotkeys.tools'), edit ? DRAW_TOOLS.map(({ labelKey, hotkey }): KeyRow => [t(labelKey), [hotkey]]) : []],
    [t('hotkeys.actions'), actions],
    [t('hotkeys.mouse'), mouse],
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <KeysFrame
        title={t('hotkeys.title')}
        description={<Trans i18nKey="hotkeys.reopen" components={{ kbd: <Kbd /> }} />}
        sections={sections}
      />
    </Dialog>
  );
}

export { HotkeysDialog };
