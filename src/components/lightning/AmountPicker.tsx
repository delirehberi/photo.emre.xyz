/** Preset satoshi amounts plus a free amount field. */

const PRESET_AMOUNTS = [21, 100, 500, 1000, 5000];

interface AmountPickerProps {
  label: string;
  placeholder: string;
  /** The chosen preset; null while a custom amount is typed */
  preset: number | null;
  custom: string;
  onPreset: (amountSats: number) => void;
  onCustom: (value: string) => void;
}

export function AmountPicker({
  label,
  placeholder,
  preset,
  custom,
  onPreset,
  onCustom,
}: AmountPickerProps) {
  return (
    <div className="space-y-2">
      <label className="font-semibold text-zinc-800 block">{label}</label>
      <div className="grid grid-cols-5 gap-1.5">
        {PRESET_AMOUNTS.map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => onPreset(amount)}
            className={`py-1.5 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
              preset === amount
                ? 'bg-amber-500 text-white font-bold shadow-xs'
                : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
            }`}
          >
            {amount}
          </button>
        ))}
      </div>

      <div className="pt-1">
        <input
          type="number"
          min={1}
          aria-label={placeholder}
          placeholder={placeholder}
          value={custom}
          onChange={(e) => onCustom(e.target.value)}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 focus:outline-none font-mono"
        />
      </div>
    </div>
  );
}
