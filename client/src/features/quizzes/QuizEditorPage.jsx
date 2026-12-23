import { useRef, useState } from 'react';
import { ArchiveRestore, Save, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import SaveBar from '../../components/SaveBar.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useFocusFirstError } from '../../hooks/useFocusFirstError.js';
import { listLessons } from '../../services/lessonsService.js';
import { createQuiz, getQuiz, updateQuiz } from '../../services/quizzesService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import QuestionListEditor from './QuestionListEditor.jsx';
import {
  changedFields,
  MAX_QUESTIONS,
  toQuizForm,
  toQuizPayload,
  validateQuiz,
  withErrorsOpen,
  withoutQuestionErrors,
} from './quizForm.js';

const LESSON_QUERY = { sort: 'title', limit: 100 };

/** Choose the lesson for a new quiz (the first 100 by title). */
function LessonSelect(props) {
  const { status, data } = useApiQuery(listLessons, LESSON_QUERY);
  const options = (data?.items ?? []).map(({ id, title }) => ({ value: id, label: title }));
  const placeholder = {
    loading: 'Loading lessons…',
    error: "Couldn't load lessons",
    success: options.length ? 'Choose a lesson' : 'Create a lesson first',
  }[status];
  return (
    <SelectField
      label="Lesson"
      options={[{ value: '', label: placeholder }, ...options]}
      {...props}
    />
  );
}

function QuizForm({ quiz, basePath, initialLessonId = '' }) {
  const navigate = useNavigate();
  const [initial] = useState(() => toQuizForm(quiz));
  const [values, setValues] = useState(initial);
  const [lessonId, setLessonId] = useState(initialLessonId);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const saved = useRef(false);
  const [formRef, focusFirstError] = useFocusFirstError();
  // Saved questions start collapsed, so a long quiz is easy to look through.
  const [openKeys, setOpenKeys] = useState(
    () => new Set(quiz ? [] : initial.questions.map(({ key }) => key)),
  );

  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || lessonId !== initialLessonId;

  const setValue = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const onChange = (event) => setValue(event.target.name, event.target.value);
  function changeQuestions(update) {
    setErrors(withoutQuestionErrors);
    setValues((current) => ({ ...current, questions: update(current.questions) }));
  }
  /** Mark the fields, open their questions, and go to the first one. */
  function showErrors(found) {
    setErrors(found);
    setOpenKeys((current) => withErrorsOpen(current, values.questions, found));
    focusFirstError();
  }

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const found = validateQuiz(values);
    if (!quiz && !lessonId) found.lessonId = 'Choose a lesson.';
    setErrors(found);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      setFormError('Some fields need attention. They are marked below.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = toQuizPayload(values);
      let result = quiz;
      if (!quiz) {
        result = await createQuiz(lessonId, payload);
      } else {
        const changes = changedFields(toQuizPayload(initial), payload);
        if (Object.keys(changes).length > 0) result = await updateQuiz(quiz.id, changes);
      }
      saved.current = true;
      navigate(`${basePath}/${result.id}`, { state: { flash: 'Quiz saved.' } });
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') showErrors(toFieldErrors(error.details));
      setFormError(error.message);
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-6" aria-busy={submitting}>
      <PageHeader
        title={quiz ? 'Edit quiz' : 'New quiz'}
        description={
          quiz?.status === 'published'
            ? 'This quiz is published. Changes apply to attempts started after you save.'
            : 'Saved as a draft. Students see it only after you publish it.'
        }
      />

      {formError && <Alert tone="error">{formError}</Alert>}

      <Card className="space-y-4">
        {quiz ? (
          <p className="text-ink-700">
            Lesson: <span className="font-semibold text-ink-900">{quiz.lesson.title}</span>
          </p>
        ) : (
          <LessonSelect
            value={lessonId}
            onChange={(event) => setLessonId(event.target.value)}
            error={errors.lessonId}
          />
        )}
        <TextField
          label="Title"
          name="title"
          maxLength={150}
          value={values.title}
          onChange={onChange}
          error={errors.title}
        />
        <TextAreaField
          label="Instructions (optional)"
          name="instructions"
          maxLength={2000}
          value={values.instructions}
          onChange={onChange}
          error={errors.instructions}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Time limit (minutes)"
            name="durationMinutes"
            type="number"
            min={0.5}
            max={240}
            step={0.5}
            value={values.durationMinutes}
            onChange={onChange}
            error={errors.durationSeconds}
          />
          <TextField
            label="Passing score (%)"
            name="passingScorePercent"
            type="number"
            min={0}
            max={100}
            value={values.passingScorePercent}
            onChange={onChange}
            error={errors.passingScorePercent}
          />
          <TextField
            label="Attempts allowed"
            name="maxAttempts"
            type="number"
            min={1}
            max={20}
            value={values.maxAttempts}
            onChange={onChange}
            error={errors.maxAttempts}
          />
        </div>
        <CheckboxField
          label="Show correct answers and explanations after submission"
          checked={values.showAnswersAfterSubmit}
          onChange={(event) => setValue('showAnswersAfterSubmit', event.target.checked)}
        />
        <CheckboxField
          label="Give students who pass a certificate"
          checked={values.awardsCertificate}
          onChange={(event) => setValue('awardsCertificate', event.target.checked)}
        />
        <div>
          <TextField
            label="Questions per attempt (optional)"
            name="questionsPerAttempt"
            type="number"
            min={1}
            max={MAX_QUESTIONS}
            value={values.questionsPerAttempt}
            onChange={onChange}
            error={errors.questionsPerAttempt}
          />
          <p className="mt-1 text-sm text-ink-500">
            Each attempt gets this many questions, chosen at random. Leave it empty to ask all.
          </p>
        </div>
        <CheckboxField
          label="Shuffle the questions for each attempt"
          checked={values.shuffleQuestions}
          onChange={(event) => setValue('shuffleQuestions', event.target.checked)}
        />
        <div>
          <CheckboxField
            label="Shuffle multiple-choice options for each attempt"
            checked={values.shuffleOptions}
            onChange={(event) => setValue('shuffleOptions', event.target.checked)}
          />
          {values.shuffleOptions && (
            <p className="pl-8 text-sm text-ink-500">
              Avoid options that depend on their place, such as “All of the above” or “Both A and
              B”.
            </p>
          )}
        </div>
      </Card>

      <QuestionListEditor
        questions={values.questions}
        max={MAX_QUESTIONS}
        errors={errors}
        openKeys={openKeys}
        setOpenKeys={setOpenKeys}
        onEdit={(next) =>
          setValues((current) => ({
            ...current,
            questions: current.questions.map((item) => (item.key === next.key ? next : item)),
          }))
        }
        onReorder={changeQuestions}
        copyFrom="bank"
        copyLabel="Add from a question bank"
      />

      <SaveBar>
        <ButtonLink icon={X} variant="ghost" to={quiz ? `${basePath}/${quiz.id}` : basePath}>
          Cancel
        </ButtonLink>
        <Button icon={Save} type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save quiz'}
        </Button>
      </SaveBar>

      <UnsavedChangesGuard dirty={dirty} savedRef={saved} noun="quiz" />
    </form>
  );
}

/** Create a quiz (optionally for ?lesson=<id>), or edit the one in the URL. */
export default function QuizEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { role } = useSelector(selectCurrentUser);
  const basePath = `/${role}/quizzes`;

  if (!id) {
    return (
      <QuizForm key="new" basePath={basePath} initialLessonId={searchParams.get('lesson') ?? ''} />
    );
  }
  return (
    <ResourceLoader key={id} fetcher={getQuiz} id={id} noun="quiz">
      {(quiz) =>
        quiz.status === 'archived' ? (
          <Alert tone="warning" title="This quiz is archived">
            <ButtonLink
              icon={ArchiveRestore}
              variant="secondary"
              size="sm"
              className="mt-1"
              to={`${basePath}/${quiz.id}`}
            >
              Open it to restore it
            </ButtonLink>
          </Alert>
        ) : (
          <QuizForm quiz={quiz} basePath={basePath} />
        )
      }
    </ResourceLoader>
  );
}
