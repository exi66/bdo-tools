import { toast } from 'sonner';

/** The same message raised twice stays one toast. */
export const toastError = (message: string, action?: { label: string; onClick: () => void }) =>
  toast.error(message, { id: message, action });

export const toastSuccess = (message: string) => toast.success(message, { id: message });

export const toastInfo = (message: string) => toast.info(message, { id: message });
