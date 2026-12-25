/** Title row of a payment dialog, with the amount being paid. */

import {
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Zap } from 'lucide-react';

interface PaymentHeaderProps {
  title: string;
  description: string;
  amountSats: number;
}

export function PaymentHeader({
  title,
  description,
  amountSats,
}: PaymentHeaderProps) {
  return (
    <DialogHeader className="space-y-1 pb-3 border-b border-zinc-100 text-left">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 border border-amber-200/80 shadow-xs">
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <DialogTitle className="text-base font-bold text-zinc-950">
              {title}
            </DialogTitle>
          </div>
        </div>
        <Badge
          variant="default"
          className="font-mono text-xs bg-amber-50 text-amber-800 border-amber-200 shadow-xs"
        >
          {amountSats} sats
        </Badge>
      </div>
      <DialogDescription className="text-xs text-zinc-500 pt-1 leading-relaxed">
        {description}
      </DialogDescription>
    </DialogHeader>
  );
}
