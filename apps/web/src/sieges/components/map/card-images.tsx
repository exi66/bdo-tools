// The screenshots of a marker's card: the small ones in it and the one opened over the whole screen.
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useImageUrl } from '@/sieges/hooks/use-image-url';

interface CardImageProps {
  id: string;
  label: string;
  onOpen: () => void;
  onRemove?: () => void;
}

function CardImage({ id, label, onOpen, onRemove }: CardImageProps) {
  const { t } = useTranslation();
  const url = useImageUrl(id, true);

  return (
    <div className="relative size-15 border transition-colors has-[>button:first-child:hover]:border-foreground">
      {url === null ? (
        <p className="p-1 text-xs text-muted-foreground">{t('card.missing_image')}</p>
      ) : (
        <button type="button" className="block size-full cursor-zoom-in" aria-label={label} onClick={onOpen}>
          {url && <img src={url} alt={label} className="size-full object-cover transition-opacity hover:opacity-70" />}
        </button>
      )}
      {onRemove && (
        <Button
          variant="secondary"
          size="icon-xs"
          className="absolute -top-1.5 -right-1.5"
          aria-label={t('card.remove_image')}
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

function FullImage({ id, label }: { id: string; label: string }) {
  const { t } = useTranslation();
  // Чужая картинка сначала качается с сервера: окно не должно быть пустым.
  const url = useImageUrl(id);
  if (url) return <img src={url} alt={label} className="max-h-[80svh] max-w-full object-contain" />;

  return (
    <div className="flex h-40 w-64 items-center justify-center text-muted-foreground">
      {url === null ? t('card.missing_image') : <Spinner />}
    </div>
  );
}

interface ZoomDialogProps {
  /** Null while nothing is opened. */
  image: string | null;
  title?: string;
  onClose: () => void;
}

function ZoomDialog({ image, title, onClose }: ZoomDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={image !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="w-fit max-w-[95vw] p-2 sm:max-w-[95vw]">
        {/* Над подложкой, а не на картинке: на скриншоте его не разглядеть. */}
        <DialogClose
          aria-label={t('close')}
          render={<Button variant="secondary" size="icon" className="absolute -top-11 right-0 shadow-md" />}
        >
          <X />
        </DialogClose>
        <DialogTitle className="sr-only">{title || t('card.open')}</DialogTitle>
        {image && <FullImage id={image} label={title || t('card.open')} />}
      </DialogContent>
    </Dialog>
  );
}

export { CardImage, ZoomDialog };
