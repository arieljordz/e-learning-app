import { RefreshCw } from 'lucide-react';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';

/** Failed request with a retry button. */
export default function LoadError({ title, error, onRetry }) {
  return (
    <Alert tone="error" title={title}>
      <p>{error.message}</p>
      <Button icon={RefreshCw} variant="secondary" size="sm" className="mt-2" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}
