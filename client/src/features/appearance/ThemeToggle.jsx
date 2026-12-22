import { Moon, Sun } from 'lucide-react';
import { buttonClass } from '../../components/ui/buttonClass.js';
import { setThemePreference, useTheme } from './theme.js';

/**
 * Switches between light and dark. An icon by default; with `withLabel`, an
 * icon and text to be styled as a navigation item through `className`.
 */
export default function ThemeToggle({ withLabel = false, className }) {
  const { isDark } = useTheme();
  const Icon = isDark ? Sun : Moon;
  const label = isDark ? 'Light mode' : 'Dark mode';

  return (
    <button
      type="button"
      aria-label={withLabel ? undefined : label}
      title={withLabel ? undefined : label}
      onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
      className={className ?? buttonClass({ variant: 'ghost', size: 'icon' })}
    >
      <Icon aria-hidden="true" className="size-6 shrink-0" />
      {withLabel && label}
    </button>
  );
}
