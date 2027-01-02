import { Toaster as SonnerToaster } from 'sonner';

export const Toaster = () => (
  <SonnerToaster
    position="top-right"
    theme="system"
    toastOptions={{
      classNames: {
        toast: 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-lg',
        description: 'text-neutral-600 dark:text-neutral-400',
        actionButton: 'bg-primary-700 hover:bg-primary-800',
        cancelButton: 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700',
      },
    }}
  />
);