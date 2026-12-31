import { useEffect } from 'react';
import { toast } from 'sonner';
import { toastError } from '@/lib/toast';

/**
 * Shows an error that lives in the state as a toast. A `lasting` one is a condition rather than an event:
 * it stays until the state clears.
 */
export function useErrorToast(message: string | null, lasting = false) {
  useEffect(() => {
    if (!message) return;
    if (!lasting) {
      toastError(message);
      return;
    }
    toast.error(message, { id: message, duration: Infinity });
    return () => void toast.dismiss(message);
  }, [message, lasting]);
}
