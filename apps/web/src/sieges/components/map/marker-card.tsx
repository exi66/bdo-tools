import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { Eye, ImagePlus, Link, Pencil } from 'lucide-react';
import type { UserMarker } from '@/sieges/types/map';
import { saveImage } from '@/sieges/app/image-store';
import { createId } from '@/sieges/map/id';
import { compressImage } from '@/sieges/map/images';
import { MAX_BODY_LENGTH, MAX_IMAGES, MAX_TITLE_LENGTH, hasCard } from '@/sieges/map/markers';
import { CardImage, ZoomDialog } from '@/sieges/components/map/card-images';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tip } from '@/sieges/components/tip';
import { FrameBar } from '@/sieges/components/frame';

interface MarkerCardProps {
  marker: UserMarker;
  readOnly: boolean;
  /** Absent while nobody else could open the link. */
  onCopyLink?: () => void;
  onUpdate: (updates: { title?: string; body?: string; images?: string[] }) => void;
  onAddImages: (ids: string[]) => void;
  onClose: () => void;
  /** Смотрим за автором: картинку во весь экран открывает он; закрыв её сами, выходим из слежки. */
  stream?: { image: string | null; stop: () => void };
  onZoom: (image: string | null) => void;
}

const imageFiles = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));

/** Карточка маркера: заголовок, текст и скриншоты. */
function MarkerCard({ marker, readOnly, onCopyLink, onUpdate, onAddImages, onClose, stream, onZoom }: MarkerCardProps) {
  const { t } = useTranslation();
  // Пустую карточку открывают, чтобы заполнить.
  const [editingWanted, setEditing] = useState(() => !hasCard(marker));
  const editing = editingWanted && !readOnly;
  const [opened, setZoomed] = useState<string | null>(null);
  const zoomed = stream ? stream.image : opened;
  // Открытое во весь экран видят те, кто следит за нами.
  useEffect(() => {
    onZoom(opened);
    return () => onZoom(null);
  }, [opened, onZoom]);
  const [imageError, setImageError] = useState(false);
  useErrorToast(imageError ? t('card.image_error') : null);
  const fileInput = useRef<HTMLInputElement>(null);
  const images = marker.images ?? [];
  const free = MAX_IMAGES - images.length;

  const addFiles = async (files: File[]) => {
    setImageError(false);
    for (const file of files.slice(0, free)) {
      try {
        const id = createId();
        await saveImage(id, await compressImage(file));
        onAddImages([id]);
      } catch {
        setImageError(true);
      }
    }
  };

  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    const files = imageFiles(e.clipboardData);
    if (!editing || !files.length) return;
    e.preventDefault();
    void addFiles(files);
  });
  useEffect(() => {
    const paste = (e: ClipboardEvent) => onPaste(e);
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  const toggleLabel = editing ? t('card.view') : t('card.edit');

  return (
    <div
      className="flex max-h-[min(30rem,60svh)] flex-col"
      onDragOver={(e) => editing && e.preventDefault()}
      onDrop={(e) => {
        if (!editing) return;
        e.preventDefault();
        void addFiles(imageFiles(e.dataTransfer));
      }}
    >
      <FrameBar
        title={
          editing ? (
            <Input
              aria-label={t('card.title')}
              placeholder={t('card.title')}
              value={marker.title ?? ''}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(e) => onUpdate({ title: e.target.value })}
            />
          ) : (
            <h2 className="wrap-anywhere whitespace-normal">{marker.title}</h2>
          )
        }
        actions={
          <>
            {onCopyLink && (
              <Tip content={t('cloud.copy_link')}>
                <Button variant="ghost" size="icon-xs" aria-label={t('cloud.copy_link')} onClick={onCopyLink}>
                  <Link />
                </Button>
              </Tip>
            )}
            {!readOnly && (
              <Tip content={toggleLabel}>
                <Button variant="ghost" size="icon-xs" aria-label={toggleLabel} onClick={() => setEditing(!editing)}>
                  {editing ? <Eye /> : <Pencil />}
                </Button>
              </Tip>
            )}
          </>
        }
        onClose={onClose}
      />

      <div className="flex min-h-0 flex-col gap-2 p-3">
        {editing ? (
          <textarea
            aria-label={t('card.body')}
            placeholder={t('card.body')}
            value={marker.body ?? ''}
            maxLength={MAX_BODY_LENGTH}
            onChange={(e) => onUpdate({ body: e.target.value })}
            className="field-sizing-content max-h-48 min-h-24 w-full shrink-0 resize-none border bg-transparent p-2 outline-none focus-visible:border-ring"
          />
        ) : marker.body ? (
          <div className="markdown min-h-0 overflow-y-auto">
            <Markdown
              remarkPlugins={[remarkGfm, remarkBreaks]}
              // Внешние картинки в чужом файле выдали бы, кто и когда его открыл.
              disallowedElements={['img']}
              components={{ a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" /> }}
            >
              {marker.body}
            </Markdown>
          </div>
        ) : (
          !images.length && <p className="text-muted-foreground">{t('card.empty')}</p>
        )}

        {(images.length > 0 || editing) && (
          <div className="flex shrink-0 flex-wrap gap-2">
            {images.map((id, i) => (
              <CardImage
                key={id}
                id={id}
                label={t('card.screenshot', { n: i + 1 })}
                onOpen={() => setZoomed(id)}
                onRemove={editing ? () => onUpdate({ images: images.filter((other) => other !== id) }) : undefined}
              />
            ))}
            {editing && free > 0 && (
              <Tip content={t('card.image_hint')}>
                <button
                  type="button"
                  aria-label={t('card.add_image')}
                  className="flex size-15 cursor-pointer flex-col items-center justify-center border border-dashed text-muted-foreground hover:text-foreground"
                  onClick={() => fileInput.current?.click()}
                >
                  <ImagePlus className="size-4" />
                  <span className="text-xs">
                    {images.length}/{MAX_IMAGES}
                  </span>
                </button>
              </Tip>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                void addFiles([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>

      <ZoomDialog image={zoomed} title={marker.title} onClose={() => (stream ? stream.stop() : setZoomed(null))} />
    </div>
  );
}

export { MarkerCard };
