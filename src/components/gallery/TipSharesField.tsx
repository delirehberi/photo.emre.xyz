/**
 * "Who took these photos?" field shared by both upload forms.
 */

import { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useAuth } from '@/lib/nostr/auth/context';
import { useI18n } from '@/lib/i18n/context';
import {
  addShareRow,
  initialTipDraft,
  resolveTipDraft,
  TipShareError,
  type ShareDraft,
  type TipDraft,
} from '@/lib/nostr/tip-share-draft';
import { MAX_TIP_SHARES, TOTAL_SHARE_PERCENT } from '@/lib/nostr/tip-shares';
import type { PhotoCredit } from '@/lib/nostr/types';

const INPUT_CLASS =
  'w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900';
const ADD_BUTTON_CLASS =
  'inline-flex items-center gap-1 font-semibold text-zinc-700 hover:text-zinc-900 cursor-pointer';

export function useTipShares() {
  const { t } = useI18n();
  const [draft, setDraft] = useState(initialTipDraft);

  /** Checks every recipient. Throws an Error with a message for the user. */
  const resolveCredit = async (): Promise<PhotoCredit> => {
    try {
      return await resolveTipDraft(draft);
    } catch (err: unknown) {
      if (!(err instanceof TipShareError)) throw err;
      throw new Error(
        t.tipShares.errors[err.code].replace('{row}', String(err.row ?? '')),
      );
    }
  };

  const reset = () => setDraft(initialTipDraft());

  return { draft, setDraft, resolveCredit, reset };
}

interface ShareRowProps {
  row: ShareDraft;
  index: number;
  onChange: (row: ShareDraft) => void;
  onRemove: () => void;
}

function ShareRow({ row, index, onChange, onRemove }: ShareRowProps) {
  const text = useI18n().t.tipShares;
  const position = String(index + 1);
  const label =
    index === 0
      ? text.photographerLabel
      : text.recipientLabel.replace('{row}', position);

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex-1 min-w-48 space-y-1">
        <span className="font-medium text-zinc-700">{label}</span>
        <input
          className={INPUT_CLASS}
          value={row.recipient}
          placeholder={text.recipientPlaceholder}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => onChange({ ...row, recipient: e.target.value })}
        />
      </label>
      {row.recipient.includes('@') && (
        <label className="w-32 space-y-1">
          <span className="font-medium text-zinc-700">{text.nameLabel}</span>
          <input
            className={INPUT_CLASS}
            value={row.name}
            maxLength={100}
            onChange={(e) => onChange({ ...row, name: e.target.value })}
          />
        </label>
      )}
      <label className="w-20 space-y-1">
        <span className="font-medium text-zinc-700">{text.percentLabel}</span>
        <input
          className={INPUT_CLASS}
          type="number"
          inputMode="numeric"
          value={row.percent}
          onChange={(e) => onChange({ ...row, percent: e.target.value })}
        />
      </label>
      {index > 0 && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={text.removeRecipient.replace('{row}', position)}
          className="mb-1.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

interface RecipientsProps {
  draft: TipDraft;
  onChange: (draft: TipDraft) => void;
}

function Recipients({ draft, onChange }: RecipientsProps) {
  const { user } = useAuth();
  const text = useI18n().t.tipShares;
  const total = draft.rows.reduce(
    (sum, row) => sum + (Number(row.percent) || 0),
    0,
  );
  const setRows = (rows: ShareDraft[]) => onChange({ ...draft, rows });

  return (
    <div className="space-y-2">
      <p className="text-zinc-500">{text.npubAdvice}</p>
      <p className="text-amber-800">{text.lightningWarning}</p>
      {draft.rows.map((row, index) => (
        <ShareRow
          key={index}
          row={row}
          index={index}
          onChange={(next) =>
            setRows(draft.rows.map((r, i) => (i === index ? next : r)))
          }
          onRemove={() => setRows(draft.rows.filter((_, i) => i !== index))}
        />
      ))}
      <div className="flex flex-wrap items-center gap-3">
        {draft.rows.length < MAX_TIP_SHARES && (
          <>
            <button
              type="button"
              className={ADD_BUTTON_CLASS}
              onClick={() => onChange(addShareRow(draft))}
            >
              <Plus className="h-3.5 w-3.5" />
              {text.addRecipient}
            </button>
            {user && (
              <button
                type="button"
                className={ADD_BUTTON_CLASS}
                onClick={() => onChange(addShareRow(draft, user.npub))}
              >
                <Plus className="h-3.5 w-3.5" />
                {text.addMyself}
              </button>
            )}
          </>
        )}
        <span
          className={
            total === TOTAL_SHARE_PERCENT
              ? 'ml-auto text-zinc-500'
              : 'ml-auto font-semibold text-red-600'
          }
        >
          {text.total.replace('{total}', String(total))}
        </span>
      </div>
    </div>
  );
}

export interface TipSharesFieldProps {
  draft: TipDraft;
  onChange: (draft: TipDraft) => void;
  disabled?: boolean;
}

export function TipSharesField({
  draft,
  onChange,
  disabled,
}: TipSharesFieldProps) {
  const text = useI18n().t.tipShares;
  const groupName = useId();

  return (
    <fieldset
      disabled={disabled}
      className="space-y-2.5 rounded-xl border border-zinc-200 p-3 text-xs"
    >
      <legend className="px-1 font-semibold text-zinc-900">
        {text.question}
      </legend>
      <div className="flex gap-4">
        {(['uploader', 'other'] as const).map((mode) => (
          <label
            key={mode}
            className="flex items-center gap-1.5 cursor-pointer"
          >
            <input
              type="radio"
              name={groupName}
              checked={draft.mode === mode}
              onChange={() => onChange({ ...draft, mode })}
            />
            {text[mode]}
          </label>
        ))}
      </div>
      <p className="text-zinc-500">{text.batchNotice}</p>
      {draft.mode === 'other' && (
        <Recipients draft={draft} onChange={onChange} />
      )}
    </fieldset>
  );
}
