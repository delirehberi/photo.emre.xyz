/** Error banner of a payment dialog. */

import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';

interface PaymentErrorProps {
  message: string;
  onRetry?: () => void;
}

export function PaymentError({ message, onRetry }: PaymentErrorProps) {
  const { t } = useI18n();

  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 flex items-start gap-2"
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
      <div className="flex-1 min-w-0 break-words">
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-[11px] text-rose-700 hover:text-rose-900 hover:bg-rose-100"
          onClick={onRetry}
        >
          <RotateCcw className="h-3 w-3 mr-1" />
          {t.common.retry}
        </Button>
      )}
    </div>
  );
}
