import { useState } from 'react';

export function ScenarioInput({
  label,
  id,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  id: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid =
    draft !== null &&
    (!Number.isInteger(Number(draft)) ||
      Number(draft) < min ||
      Number(draft) > max);
  return (
    <div className="scenario-field">
      <label htmlFor={id}>{label}</label>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label + ' exact value ' + unit}
        min={min}
        max={max}
        step={1}
        value={draft ?? value}
        aria-invalid={invalid}
        aria-describedby={invalid ? id + '-help' : undefined}
        onChange={(e) => {
          const raw = e.currentTarget.value;
          const n = Number(raw);
          setDraft(raw);
          if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {invalid && (
        <small id={id + '-help'}>
          Enter a whole number from {min} to {max}. Showing {value} until then.
        </small>
      )}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-valuetext={value + ' ' + unit}
        onChange={(e) => {
          setDraft(null);
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}
