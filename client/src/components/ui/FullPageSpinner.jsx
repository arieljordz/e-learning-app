import Spinner from './Spinner.jsx';

export default function FullPageSpinner({ label = 'Loading' }) {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner label={label} />
    </div>
  );
}
