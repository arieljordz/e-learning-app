import { useEffect } from 'react';
import { LogOut } from 'lucide-react';
import { useBlocker } from 'react-router';
import ConfirmDialog from './ui/ConfirmDialog.jsx';

/**
 * Warn before unsaved work is lost: in-app navigation, reload, or tab close.
 * Set `savedRef.current = true` right before navigating away after a save.
 */
export default function UnsavedChangesGuard({ dirty, savedRef, noun }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !savedRef.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (blocker.state !== 'blocked') return null;
  return (
    <ConfirmDialog
      open
      title="Leave without saving?"
      description={`Your changes to this ${noun} will be lost.`}
      confirmLabel="Leave"
      confirmIcon={LogOut}
      tone="danger"
      onClose={() => blocker.reset()}
      onConfirm={() => blocker.proceed()}
    />
  );
}
