'use client';

import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { toastError } from '@/lib/toast';

/** How long a text counts as just copied. */
const COPIED_MS = 2000;

/** Copying with a mark that goes away by itself; `copy` says whether the clipboard took the text. */
export function useCopy(text: string) {
  // A new object on every copy, so that copying again starts the time over.
  const [done, setDone] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [done]);

  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setDone({ text });
        return true;
      },
      () => false,
    );
  return { copied: done?.text === text, copy };
}

/** A button that copies a text and shows a tick for a while. `message` is also shown as a toast. */
export function CopyButton({ text, label, message }: { text: string; label: string; message?: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy(text);
  const onClick = async () => {
    if (!(await copy())) toastError(t('account.failed'));
    else if (message) toast.success(message);
  };
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} onClick={() => void onClick()}>
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
