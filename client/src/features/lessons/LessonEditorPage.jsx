import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useBlocker, useNavigate, useParams } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { createLesson, updateLesson } from '../../services/lessonsService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { toOptions, TYPE_LABELS } from './labels.js';
import LessonArticle from './LessonArticle.jsx';
import LessonLoader from './LessonLoader.jsx';
import RichTextEditor from './RichTextEditor.jsx';
import { useSubjectOptions } from './useSubjectOptions.js';

const TYPE_OPTIONS = toOptions(TYPE_LABELS);

const toFormValues = (lesson) => ({
  title: lesson?.title ?? '',
  description: lesson?.description ?? '',
  type: lesson?.type ?? 'lesson',
  category: lesson?.category ?? '',
  subjectId: lesson?.subject?.id ?? '',
  content: lesson?.content ?? '',
});

function LessonForm({ lesson, basePath }) {
  const navigate = useNavigate();
  const [initial] = useState(() => toFormValues(lesson));
  const [values, setValues] = useState(initial);
  const [previewing, setPreviewing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const saved = useRef(false);

  const subjects = useSubjectOptions();
  const subjectOptions = [{ value: '', label: 'Choose a subject' }, ...subjects.options];
  // Keep showing the lesson's current subject even if it has been archived.
  if (lesson?.subject && !subjects.options.some(({ value }) => value === lesson.subject.id)) {
    subjectOptions.push({ value: lesson.subject.id, label: lesson.subject.name });
  }

  const changes = Object.fromEntries(
    Object.entries(values).filter(([name, value]) => value !== initial[name]),
  );
  const dirty = Object.keys(changes).length > 0;

  // Warn before losing work: in-app navigation, then reload or tab close.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setValue = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const onChange = (event) => setValue(event.target.name, event.target.value);

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const errors = {};
    if (!values.title.trim()) errors.title = 'Required.';
    if (!values.subjectId) errors.subjectId = 'Choose a subject.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setPreviewing(false);
      return;
    }

    setSubmitting(true);
    try {
      let result = lesson;
      if (!lesson) result = await createLesson(values);
      else if (dirty) result = await updateLesson(lesson.id, changes);
      saved.current = true;
      navigate(`${basePath}/${result.id}`, { state: { flash: 'Lesson saved.' } });
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') {
        setFieldErrors(toFieldErrors(error.details));
        setPreviewing(false);
      } else {
        setFormError(error.message);
      }
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-6" aria-busy={submitting}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">
            {lesson ? 'Edit lesson' : 'New lesson'}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {lesson?.status === 'published'
              ? 'This lesson is published. Students see your changes as soon as you save.'
              : 'Saved as a draft. Students see it only after you publish it.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink variant="ghost" to={lesson ? `${basePath}/${lesson.id}` : basePath}>
            Cancel
          </ButtonLink>
          <Button
            variant="secondary"
            aria-pressed={previewing}
            onClick={() => setPreviewing((current) => !current)}
          >
            {previewing ? 'Back to editing' : 'Preview'}
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save lesson'}
          </Button>
        </div>
      </div>

      {formError && <Alert tone="error">{formError}</Alert>}
      {subjects.status === 'error' && (
        <Alert tone="error" title="Couldn't load subjects">
          <Button variant="secondary" size="sm" className="mt-1" onClick={subjects.reload}>
            Try again
          </Button>
        </Alert>
      )}
      {subjects.status === 'success' && subjects.options.length === 0 && (
        <Alert tone="warning">There are no subjects yet. Create one before saving a lesson.</Alert>
      )}

      {previewing && (
        <Card>
          <LessonArticle
            lesson={{
              ...values,
              subject: { name: subjectOptions.find((o) => o.value === values.subjectId)?.label },
            }}
          />
        </Card>
      )}
      {/* Hidden rather than unmounted, so the editor keeps its undo history. */}
      <Card className={previewing ? 'hidden' : 'space-y-4'}>
        <TextField
          label="Title"
          name="title"
          maxLength={150}
          value={values.title}
          onChange={onChange}
          error={fieldErrors.title}
        />
        <TextAreaField
          label="Description (optional)"
          name="description"
          maxLength={500}
          rows={2}
          value={values.description}
          onChange={onChange}
          error={fieldErrors.description}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Subject"
            name="subjectId"
            options={subjectOptions}
            value={values.subjectId}
            onChange={onChange}
            error={fieldErrors.subjectId}
          />
          <SelectField
            label="Type"
            name="type"
            options={TYPE_OPTIONS}
            value={values.type}
            onChange={onChange}
            error={fieldErrors.type}
          />
          <TextField
            label="Category (optional)"
            name="category"
            maxLength={60}
            value={values.category}
            onChange={onChange}
            error={fieldErrors.category}
          />
        </div>
        <RichTextEditor
          label="Content"
          initialHtml={initial.content}
          onChange={(html) => setValue('content', html)}
          error={fieldErrors.content}
        />
      </Card>

      {blocker.state === 'blocked' && (
        <ConfirmDialog
          open
          title="Leave without saving?"
          description="Your changes to this lesson will be lost."
          confirmLabel="Leave"
          tone="danger"
          onClose={() => blocker.reset()}
          onConfirm={() => blocker.proceed()}
        />
      )}
    </form>
  );
}

/** Create a lesson, or edit the one in the URL. */
export default function LessonEditorPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const basePath = `/${role}/lessons`;

  if (!id) return <LessonForm key="new" basePath={basePath} />;
  return (
    <LessonLoader key={id} id={id}>
      {(lesson) =>
        lesson.status === 'archived' ? (
          <Alert tone="warning" title="This lesson is archived">
            <ButtonLink
              variant="secondary"
              size="sm"
              className="mt-1"
              to={`${basePath}/${lesson.id}`}
            >
              Open it to restore it
            </ButtonLink>
          </Alert>
        ) : (
          <LessonForm lesson={lesson} basePath={basePath} />
        )
      }
    </LessonLoader>
  );
}
