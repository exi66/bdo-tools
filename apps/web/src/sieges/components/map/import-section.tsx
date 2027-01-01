import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileUp } from 'lucide-react';
import type { useMapImport } from '@/sieges/hooks/use-map-import';
import { isMapFile } from '@/sieges/app/open-map-file';
import { MAP_FILE_EXTENSION } from '@/sieges/map/map-file';
import { decodeShareCode } from '@/sieges/map/share-code';
import { DialogFrame } from '@/sieges/components/dialog-frame';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

/** The button and the window that opens somebody's map: from a file or from a code of the old version. */
function ImportButton({ importer }: { importer: ReturnType<typeof useMapImport> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  useErrorToast(invalid ? t('import_error') : null);
  /** A file is held over the window. */
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const latestCode = useRef('');

  const close = () => {
    latestCode.current = '';
    setCode('');
    setInvalid(false);
    setOver(false);
    setOpen(false);
  };

  // The window closes at once: what is asked about the map is asked over the map.
  const openFile = (file: File) => {
    close();
    void importer.openFile(file);
  };

  const readCode = async (value: string) => {
    setInvalid(false);
    latestCode.current = value;
    setCode(value);
    if (!value.trim()) return;
    const decoded = await decodeShareCode(value);
    // The field may have changed, or the window closed, while the code was being decoded.
    if (latestCode.current !== value) return;
    if (!decoded) return setInvalid(true);
    close();
    importer.receive({ board: decoded });
  };

  return (
    <>
      <Button variant="outline" size="icon-sm" aria-label={t('maps.open_file')} onClick={() => setOpen(true)}>
        <FileUp />
      </Button>
      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogFrame title={t('maps.open_file')}>
          {/* The whole body takes a dropped file, and keeps it from the map under the window (MapDrop). */}
          <div
            className="-m-4 flex flex-col gap-4 p-4"
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              const file = [...e.dataTransfer.files].find(isMapFile);
              if (file) openFile(file);
              else importer.fail();
            }}
          >
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className={cn(
                'flex w-full cursor-pointer flex-col items-center gap-2 border-2 border-dashed px-4 py-8 text-center transition-colors',
                over ? 'border-primary bg-primary/10' : 'hover:border-foreground/30 hover:bg-muted/50',
              )}
            >
              <FileUp className="size-7 text-muted-foreground" />
              <span className="text-sm font-medium">{t('maps.dropzone')}</span>
              <span className="text-xs text-muted-foreground">{MAP_FILE_EXTENSION}</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept={MAP_FILE_EXTENSION}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) openFile(file);
                e.target.value = '';
              }}
            />

            <div className="flex items-center gap-4 text-xl font-semibold tracking-widest text-muted-foreground uppercase">
              <Separator className="flex-1" />
              {t('maps.or')}
              <Separator className="flex-1" />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="old-code" className="text-xs text-muted-foreground">
                {t('maps.old_code')}
              </label>
              <Input
                id="old-code"
                placeholder={t('maps.old_code_placeholder')}
                className="truncate text-xs"
                value={code}
                aria-invalid={invalid}
                onChange={(e) => void readCode(e.target.value)}
              />
            </div>
          </div>
        </DialogFrame>
      </Dialog>
    </>
  );
}

export { ImportButton };
