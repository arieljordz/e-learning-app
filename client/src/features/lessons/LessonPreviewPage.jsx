import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useParams } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { changeLessonStatus } from '../../services/lessonsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { STATUS_LABELS, STATUS_TONES } from './labels.js';
import LessonArticle from './LessonArticle.jsx';
import LessonLoader from './LessonLoader.jsx';

const DONE = {
  publish: 'Lesson published. Students can read it now.',
  unpublish: 'Lesson unpublished. Students can no longer see it.',
  archive: 'Lesson archived.',
  restore: 'Lesson restored as a draft.',
};

function LessonPreview({ lesson, basePath, reload }) {
  const location = useLocation();
  const [notice, setNotice] = useState(
    location.state?.flash ? { tone: 'success', text: location.state.flash } : null,
  );
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function run(action) {
    await changeLessonStatus(lesson.id, action);
    setNotice({ tone: 'success', text: DONE[action] });
    reload();
  }

  /** For buttons without a dialog: show progress and errors on the page. */
  const runInline = (action) => async () => {
    setBusy(true);
    try {
      await run(action);
    } catch (error) {
      setNotice({ tone: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const archived = lesson.status === 'archived';

  return (
    <div className="space-y-6">
      <Link to={basePath} className="text-sm font-medium text-brand-700 hover:underline">
        Back to lessons
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <StatusBadge tone={STATUS_TONES[lesson.status]}>
            {STATUS_LABELS[lesson.status]}
          </StatusBadge>
          <p className="text-sm text-ink-500">This is how students see the lesson.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!archived && (
            <>
              <Button variant="ghost" onClick={() => setConfirming(true)}>
                Archive
              </Button>
              <ButtonLink variant="secondary" to={`${basePath}/${lesson.id}/edit`}>
                Edit
              </ButtonLink>
            </>
          )}
          {lesson.status === 'draft' && (
            <Button disabled={busy} onClick={runInline('publish')}>
              Publish
            </Button>
          )}
          {lesson.status === 'published' && (
            <Button variant="secondary" disabled={busy} onClick={runInline('unpublish')}>
              Unpublish
            </Button>
          )}
          {archived && (
            <Button disabled={busy} onClick={runInline('restore')}>
              Restore as draft
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      <Card>
        <LessonArticle lesson={lesson} />
      </Card>

      {confirming && (
        <ConfirmDialog
          open
          title="Archive lesson?"
          description="Students will no longer see it. You can restore it later as a draft."
          confirmLabel="Archive"
          tone="danger"
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await run('archive');
            setConfirming(false);
          }}
        />
      )}
    </div>
  );
}

/** Teacher/admin view of one lesson: a student-style preview plus publishing controls. */
export default function LessonPreviewPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  return (
    <LessonLoader key={id} id={id}>
      {(lesson, reload) => (
        <LessonPreview lesson={lesson} basePath={`/${role}/lessons`} reload={reload} />
      )}
    </LessonLoader>
  );
}
