import { AlertTriangle } from 'lucide-react';
import { Card } from './Card';
import { Button } from './Button';

interface QueryErrorStateProps {
  title?: string;
  error?: unknown;
  onRetry?: () => void;
}

export function QueryErrorState({
  title = 'No se pudo cargar la información',
  error,
  onRetry,
}: QueryErrorStateProps) {
  const detail = error instanceof Error ? error.message : '';
  return (
    <Card className="border-error-border dark:border-error-borderDark bg-error-bg/60 dark:bg-error-bgDark/40">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-error-DEFAULT flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-error-dark dark:text-error-light">{title}</p>
            {detail && <p className="text-xs text-error-dark/80 dark:text-error-light/80">{detail}</p>}
          </div>
        </div>
        {onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Reintentar
          </Button>
        )}
      </div>
    </Card>
  );
}
