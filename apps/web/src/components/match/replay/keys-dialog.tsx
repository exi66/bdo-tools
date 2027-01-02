'use client';

// What the keyboard and the mouse do in the player; the keys are those of use-keys.ts.
import { Trans, useTranslation } from 'react-i18next';
import { KeysFrame, type KeyRow } from '@/components/keys-frame';
import { Dialog } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';

export function KeysDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const sections: [string, KeyRow[]][] = [
    [
      t('keys.actions'),
      [
        [t('keys.toggle'), ['Space', 'K']],
        [t('keys.jump5'), ['←', '→']],
        [t('keys.jump10'), ['J', 'L']],
        [t('keys.share'), ['0–9']],
        [t('keys.ends'), ['Home', 'End']],
        [t('keys.frame'), [',', '.']],
        [t('keys.speed'), ['<', '>']],
        [t('keys.round'), ['Shift', 'P', 'N']],
        [t('keys.fullScreen'), ['F']],
        [t('keys.follow'), ['C']],
        [t('keys.help'), ['?']],
      ],
    ],
    [
      t('keys.mouse'),
      [
        [t('keys.rotate'), [t('keys.leftDrag')]],
        [t('keys.pan'), [t('keys.rightDrag')]],
        [t('keys.zoom'), [t('keys.wheel')]],
        [t('keys.player'), [t('keys.click')]],
      ],
    ],
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <KeysFrame
        title={t('keys.title')}
        description={<Trans i18nKey="keys.reopen" components={{ kbd: <Kbd /> }} />}
        sections={sections}
      />
    </Dialog>
  );
}
