import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useTranslation } from 'react-i18next';
import type { useMapImport } from '@/sieges/hooks/use-map-import';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/sieges/components/confirm-dialog';
import { Loader } from '@/sieges/components/loader';

/** Что видно, пока чужая карта читается и ждёт решения. */
function MapImport({ importer }: { importer: ReturnType<typeof useMapImport> }) {
  const { t } = useTranslation();
  useErrorToast(importer.failed ? t('maps.file_error') : null);

  return (
    <>
      {importer.reading && <Loader label={t('loading.file')} />}
      <ConfirmDialog
        open={!!importer.pending}
        text={t('maps.replace_text')}
        confirmLabel={t('maps.replace')}
        onConfirm={importer.replace}
        onCancel={importer.cancel}
      >
        <Button variant="outline" onClick={importer.asNew}>
          {t('maps.as_new')}
        </Button>
        <Button variant="outline" onClick={importer.append}>
          {t('maps.append')}
        </Button>
      </ConfirmDialog>
    </>
  );
}

export { MapImport };
