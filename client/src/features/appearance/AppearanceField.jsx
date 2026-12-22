import { useId } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { setThemePreference, useTheme } from './theme.js';

const CHOICES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Same as device', icon: Monitor },
];

/** Choose light, dark, or whatever the device uses. Applies at once. */
export default function AppearanceField({ labelledBy }) {
  const name = useId();
  const { preference } = useTheme();

  return (
    <div role="radiogroup" aria-labelledby={labelledBy}>
      <div className="grid gap-3 sm:grid-cols-3">
        {CHOICES.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-ink-400 px-3 py-2 font-medium leading-tight text-ink-900 hover:bg-brand-50 has-checked:border-brand-600 has-checked:bg-brand-100"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={preference === value}
              onChange={() => setThemePreference(value)}
              className="size-5 shrink-0 accent-brand-600"
            />
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-3 text-sm text-ink-500">Saved on this device only.</p>
    </div>
  );
}
