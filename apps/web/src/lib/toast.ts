import { toast } from 'sonner';

/** The same message raised twice stays one toast. */
export const toastError = (message: string, action?: { label: string; onClick: () => void }) =>
  toast.error(message, { id: message, action });
