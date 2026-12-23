import { RefreshCw } from 'lucide-react';
import { useApiQuery } from '../hooks/useApiQuery.js';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import EmptyState from './ui/EmptyState.jsx';
import Spinner from './ui/Spinner.jsx';

/**
 * Load one item by id and handle its loading, missing, and error states.
 * `fetcher` must be a stable service function; `children` gets (item, reload).
 */
export default function ResourceLoader({ fetcher, id, noun, children }) {
  const { status, data: item, error, reload } = useApiQuery(fetcher, id);

  if (status === 'error') {
    // 400 means the id in the address is malformed.
    if (error.status === 404 || error.status === 400) {
      return (
        <EmptyState title={`${noun[0].toUpperCase()}${noun.slice(1)} not found`}>
          It may have been unpublished, or the link is wrong.
        </EmptyState>
      );
    }
    return (
      <Alert tone="error" title={`Couldn't load the ${noun}`}>
        <p>{error.message}</p>
        <Button icon={RefreshCw} variant="secondary" size="sm" className="mt-2" onClick={reload}>
          Try again
        </Button>
      </Alert>
    );
  }
  if (!item) return <Spinner label={`Loading ${noun}`} />;
  return children(item, reload);
}
