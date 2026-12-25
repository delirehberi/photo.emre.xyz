import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/i18n/dictionary';
import { AlertTriangle } from 'lucide-react';

export interface PhotoDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: Locale;
  confirming?: boolean;
  error?: string | null;
  onConfirm: () => void;
}

export function photoDeleteCopy(locale: Locale, confirming = false) {
  if (locale === 'en') {
    return {
      title: 'Delete this photo?',
      description:
        'This photo will be removed from the album. Other photos in the same upload stay published.',
      copies:
        'Other relays and media servers may still keep copies of this photo. Deletion here cannot force every copy on the network to disappear.',
      cancel: 'Cancel',
      confirm: confirming ? 'Deleting...' : 'Delete photo',
    };
  }

  return {
    title: 'Bu fotoğraf silinsin mi?',
    description:
      'Bu fotoğraf albümden kaldırılır. Aynı yüklemedeki diğer fotoğraflar yayında kalır.',
    copies:
      'Diğer röleler ve medya sunucuları bu fotoğrafın kopyalarını tutmaya devam edebilir. Buradaki silme, ağdaki her kopyanın kaybolmasını sağlayamaz.',
    cancel: 'Vazgeç',
    confirm: confirming ? 'Siliniyor...' : 'Fotoğrafı sil',
  };
}

export function PhotoDeleteDialog({
  open,
  onOpenChange,
  locale,
  confirming = false,
  error,
  onConfirm,
}: PhotoDeleteDialogProps) {
  const copy = photoDeleteCopy(locale, confirming);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-zinc-800 bg-zinc-950 text-zinc-100">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-zinc-50">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            {copy.title}
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            {copy.description}
          </DialogDescription>
        </DialogHeader>

        <p className="rounded-lg border border-amber-500/30 bg-amber-950/40 p-3 text-xs leading-relaxed text-amber-100">
          {copy.copies}
        </p>

        {error && (
          <p role="alert" className="text-xs text-rose-400">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={confirming}
            className="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
          >
            {copy.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={confirming}
          >
            {copy.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
