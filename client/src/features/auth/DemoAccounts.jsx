import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { DEMO_ACCOUNTS } from '../../config.js';

/**
 * Shared test accounts for visitors, closed on every visit. Shows nothing when
 * the list in config.js is empty. `onSignIn({ email, password })` resolves to
 * whether the sign-in succeeded.
 */
export default function DemoAccounts({ disabled, onSignIn }) {
  const clickedRef = useRef(null);
  const [failures, setFailures] = useState(0);

  // Disabling a button drops its keyboard focus: give it back for another try.
  useEffect(() => {
    if (failures > 0) clickedRef.current?.focus({ preventScroll: true });
  }, [failures]);

  if (DEMO_ACCOUNTS.length === 0) return null;

  async function onClick(event, { email, password }) {
    clickedRef.current = event.currentTarget;
    const signedIn = await onSignIn({ email, password });
    if (!signedIn) setFailures((count) => count + 1);
  }

  return (
    <details className="group mt-5 border-t border-ink-200 pt-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg font-medium text-brand-700 [&::-webkit-details-marker]:hidden">
        Just exploring? Use a test account
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <p className="mt-2 text-pretty text-ink-700">
        Everyone shares these accounts, so don&apos;t enter personal details.
      </p>
      <ul className="mt-2 divide-y divide-ink-200">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.email} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0 text-sm text-ink-500 [overflow-wrap:anywhere]">
              <p className="text-base font-semibold text-ink-900">{account.role}</p>
              <p>
                Email: <span className="text-ink-900">{account.email}</span>
              </p>
              <p>
                Password: <span className="text-ink-900">{account.password}</span>
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              aria-label={`Sign in as ${account.role}`}
              disabled={disabled}
              onClick={(event) => onClick(event, account)}
            >
              Sign in
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
