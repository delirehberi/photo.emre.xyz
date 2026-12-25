/**
 * Text of the viewer's share button and of the copy chooser. Kept apart from the
 * main dictionaries, which are already far too long.
 */

import type { Locale } from './dictionary';

export interface ShareDictionary {
  share: string;
  linkCopied: string;
  failed: string;
  chooseCopy: string;
}

const en: ShareDictionary = {
  share: 'Share',
  linkCopied: 'Link copied',
  failed: 'Could not share',
  chooseCopy:
    'More than one person uploaded this photo. Choose the copy you want to see:',
};

const tr: ShareDictionary = {
  share: 'Paylaş',
  linkCopied: 'Bağlantı kopyalandı',
  failed: 'Paylaşılamadı',
  chooseCopy:
    'Bu fotoğrafı birden fazla kişi yükledi. Görmek istediğiniz kopyayı seçin:',
};

export const SHARE_TEXT: Record<Locale, ShareDictionary> = { en, tr };
