import { useRef, useState } from 'react';
import { ArchiveRestore, Eye, Pencil, RefreshCw, Save, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import SaveBar from '../../components/SaveBar.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { useFocusFirstError } from '../../hooks/useFocusFirstError.js';
import { createLesson, updateLesson } from '../../services/lessonsService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { toOptions } from '../../utils/contentLabels.js';
import { TYPE_LABELS } from './labels.js';
import AudienceField from './AudienceField.jsx';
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
  classIds: (lesson?.classes ?? []).map(({ id }) => id).sort(),
});

function LessonForm({ lesson, basePath, user }) {
  const navigate = useNavigate();
  const [initial] = useState(() => toFormValues(lesson));
  const [values, setValues] = useState(initial);
  const [audience, setAudience] = useState(initial.classIds.length > 0 ? 'classes' : 'everyone');
  const [previewing, setPreviewing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const saved = useRef(false);
  const [formRef, focusFirstError] = useFocusFirstError();

  const subjects = useSubjectOptions();
  const subjectOptions = [{ value: '', label: 'Choose a subject' }, ...subjects.options];
  // Keep showing the lesson's current subject even if it has been archived.
  if (lesson?.subject && !subjects.options.some(({ value }) => value === lesson.subject.id)) {
    subjectOptions.push({ value: lesson.subject.id, label: lesson.subject.name });
  }

  // Choices are kept while switching the audience, but only sent for "classes".
  const input = { ...values, classIds: audience === 'classes' ? values.classIds : [] };
  const changes = Object.fromEntries(
    Object.entries(input).filter(([name, value]) => String(value) !== String(initial[name])),
  );
  const dirty = Object.keys(changes).length > 0;

  const setValue = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const onChange = (event) => setValue(event.target.name, event.target.value);

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const errors = {};
    if (!values.title.trim()) errors.title = 'Required.';
    if (!values.subjectId) errors.subjectId = 'Choose a subject.';
    if (audience === 'classes' && values.classIds.length === 0) {
      errors.classIds = 'Choose at least one class, or every student.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setPreviewing(false);
      focusFirstError();
      return;
    }

    setSubmitting(true);
    try {
      let result = lesson;
      if (!lesson) result = await createLesson(input);
      else if (dirty) result = await updateLesson(lesson.id, changes);
      saved.current = true;
      navigate(`${basePath}/${result.id}`, { state: { flash: 'Lesson saved.' } });
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') {
        setFieldErrors(toFieldErrors(error.details));
        setPreviewing(false);
        focusFirstError();
      } else {
        setFormError(error.message);
      }
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-6" aria-busy={submitting}>
      <PageHeader
        title={lesson ? 'Edit lesson' : 'New lesson'}
        description={
          lesson?.status === 'published'
            ? 'This lesson is published. Students see your changes as soon as you save.'
            : 'Saved as a draft. Students see it only after you publish it.'
        }
      />

      {formError && <Alert tone="error">{formError}</Alert>}
      {subjects.status === 'error' && (
        <Alert tone="error" title="Couldn't load subjects">
          <Button
            icon={RefreshCw}
            variant="secondary"
            size="sm"
            className="mt-1"
            onClick={subjects.reload}
          >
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
        <AudienceField
          teacherId={lesson?.teacher?.id ?? user.id}
          assigned={lesson?.classes ?? []}
          audience={audience}
          classIds={values.classIds}
          onAudienceChange={setAudience}
          onClassIdsChange={(classIds) => setValue('classIds', [...classIds].sort())}
          error={fieldErrors.classIds}
        />
        <RichTextEditor
          label="Content"
          initialHtml={initial.content}
          onChange={(html) => setValue('content', html)}
          error={fieldErrors.content}
        />
      </Card>

      <SaveBar>
        <ButtonLink icon={X} variant="ghost" to={lesson ? `${basePath}/${lesson.id}` : basePath}>
          Cancel
        </ButtonLink>
        <Button
          icon={previewing ? Pencil : Eye}
          variant="secondary"
          onClick={() => {
            setPreviewing((current) => !current);
            window.scrollTo?.(0, 0);
          }}
        >
          {previewing ? 'Edit' : 'Preview'}
        </Button>
        <Button icon={Save} type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save lesson'}
        </Button>
      </SaveBar>

      <UnsavedChangesGuard dirty={dirty} savedRef={saved} noun="lesson" />
    </form>
  );
}

/** Create a lesson, or edit the one in the URL. */
export default function LessonEditorPage() {
  const { id } = useParams();
  const user = useSelector(selectCurrentUser);
  const basePath = `/${user.role}/lessons`;

  if (!id) return <LessonForm key="new" basePath={basePath} user={user} />;
  return (
    <LessonLoader key={id} id={id}>
      {(lesson) =>
        lesson.status === 'archived' ? (
          <Alert tone="warning" title="This lesson is archived">
            <ButtonLink
              icon={ArchiveRestore}
              variant="secondary"
              size="sm"
              className="mt-1"
              to={`${basePath}/${lesson.id}`}
            >
              Open it to restore it
            </ButtonLink>
          </Alert>
        ) : (
          <LessonForm lesson={lesson} basePath={basePath} user={user} />
        )
      }
    </LessonLoader>
  );
}
