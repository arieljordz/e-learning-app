import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getLesson } from '../../services/lessonsService.js';

/** Load one lesson and handle its loading, missing, and error states. */
export default function LessonLoader({ id, children }) {
  const { status, data: lesson, error, reload } = useApiQuery(getLesson, id);

  if (status === 'error') {
    // 400 means the id in the address is malformed.
    if (error.status === 404 || error.status === 400) {
      return (
        <EmptyState title="Lesson not found">
          It may have been unpublished, or the link is wrong.
        </EmptyState>
      );
    }
    return (
      <Alert tone="error" title="Couldn't load the lesson">
        <p>{error.message}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
          Try again
        </Button>
      </Alert>
    );
  }
  if (!lesson) return <Spinner label="Loading lesson" />;
  return children(lesson, reload);
}
