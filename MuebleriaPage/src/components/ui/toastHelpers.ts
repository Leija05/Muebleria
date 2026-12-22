import { toast } from 'sonner';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading' | 'promise';

export interface ToastOptions {
  description?: string;
  action?: React.ReactNode;
  onAutoClose?: () => void;
  duration?: number;
  [key: string]: unknown;
}

export function showToast(message: string, type: ToastType = 'info', options?: ToastOptions) {
  switch (type) {
    case 'success':
      return toast.success(message, options);
    case 'error':
      return toast.error(message, options);
    case 'warning':
      return toast.warning(message, options);
    case 'info':
      return toast.info(message, options);
    case 'loading':
      return toast.loading(message, options);
    case 'promise':
      return toast.promise(Promise.resolve(message), options as { loading: string; success: string; error: string });
    default:
      return toast(message, options);
  }
}

export function dismissToast(id?: string | number) {
  toast.dismiss(id);
}

function toastPromise<T>(
  promise: Promise<T>,
  messages: { loading: string; success: string | ((data: T) => string); error: string | ((error: unknown) => string) }
) {
  return toast.promise(promise, messages);
}

export const toastHelpers = {
  success: (message: string, options?: ToastOptions) => showToast(message, 'success', options),
  error: (message: string, options?: ToastOptions) => showToast(message, 'error', options),
  warning: (message: string, options?: ToastOptions) => showToast(message, 'warning', options),
  info: (message: string, options?: ToastOptions) => showToast(message, 'info', options),
  loading: (message: string, options?: ToastOptions) => showToast(message, 'loading', options),
  promise: toastPromise,
  dismiss: dismissToast,
};