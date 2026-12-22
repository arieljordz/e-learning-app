import { useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listLessons } from '../../services/lessonsService.js';
import { createQuiz, getQuiz, updateQuiz } from '../../services/quizzesService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import QuestionEditor from './QuestionEditor.jsx';
import {
  changedFields,
  MAX_QUESTIONS,
  moveItem,
  newQuestion,
  toQuizForm,
  toQuizPayload,
  validateQuiz,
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

  const dirty = JSON.stringify(values) !== JSON.stringify(initial) || lessonId !== initialLessonId;

  const setValue = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const onChange = (event) => setValue(event.target.name, event.target.value);
  /** Question errors are tied to positions, so clear them when positions change. */
  function changeQuestions(update) {
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([path]) => !path.startsWith('questions'))),
    );
    setValues((current) => ({ ...current, questions: update(current.questions) }));
  }
  const addQuestion = (type) => () =>
    changeQuestions((questions) => [...questions, newQuestion(type)]);

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const found = validateQuiz(values);
    if (!quiz && !lessonId) found.lessonId = 'Choose a lesson.';
    setErrors(found);
    if (Object.keys(found).length > 0) {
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
      if (error.code === 'VALIDATION_ERROR') setErrors(toFieldErrors(error.details));
      setFormError(error.message);
      setSubmitting(false);
    }
  }

  const { questions } = values;
  const totalPoints = questions.reduce((sum, { points }) => sum + (Number(points) || 0), 0);
  const full = questions.length >= MAX_QUESTIONS;

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-6" aria-busy={submitting}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">
            {quiz ? 'Edit quiz' : 'New quiz'}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {quiz?.status === 'published'
              ? 'This quiz is published. Changes apply to attempts started after you save.'
              : 'Saved as a draft. Students see it only after you publish it.'}
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink variant="ghost" to={quiz ? `${basePath}/${quiz.id}` : basePath}>
            Cancel
          </ButtonLink>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save quiz'}
          </Button>
        </div>
      </div>

      {formError && <Alert tone="error">{formError}</Alert>}

      <Card className="space-y-4">
        {quiz ? (
          <p className="text-sm text-ink-700">
            Lesson: <span className="font-medium text-ink-900">{quiz.lesson.title}</span>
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
        <label className="flex items-center gap-2 text-sm text-ink-900">
          <input
            type="checkbox"
            className="size-4 accent-brand-600"
            checked={values.showAnswersAfterSubmit}
            onChange={(event) => setValue('showAnswersAfterSubmit', event.target.checked)}
          />
          Show correct answers and explanations after submission
        </label>
      </Card>

      <div>
        <h2 className="text-lg font-semibold text-ink-900">Questions</h2>
        <p className="text-sm text-ink-500" aria-live="polite">
          {questions.length} of {MAX_QUESTIONS} questions · {totalPoints} total points
        </p>
        {errors.questions && <p className="mt-1 text-xs text-danger-700">{errors.questions}</p>}
      </div>

      {questions.map((question, index) => (
        <QuestionEditor
          key={question.key}
          question={question}
          number={index + 1}
          isLast={index === questions.length - 1}
          errorFor={(path) => errors[`questions.${index}.${path}`]}
          onChange={(next) =>
            setValues((current) => ({
              ...current,
              questions: current.questions.map((item) => (item.key === next.key ? next : item)),
            }))
          }
          onMove={(offset) => changeQuestions((items) => moveItem(items, index, offset))}
          onRemove={() =>
            changeQuestions((items) => items.filter((item) => item.key !== question.key))
          }
        />
      ))}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={full} onClick={addQuestion('multiple_choice')}>
          Add multiple choice
        </Button>
        <Button variant="secondary" disabled={full} onClick={addQuestion('true_false')}>
          Add true/false
        </Button>
      </div>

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
