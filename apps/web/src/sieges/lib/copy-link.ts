import { toast } from 'sonner';
import { toastError } from '@/lib/toast';

/** Without a clipboard the link is shown, to be copied by hand. */
export const copyLink = (link: string, copied: string) =>
  void navigator.clipboard.writeText(link).then(
    () => toast.success(copied),
    () => toastError(link),
  );
