import { useState } from 'react';
import { ChartColumn, ChartLine } from 'lucide-react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';
import PublishBar from '../../components/PublishBar.jsx';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { changeQuizStatus, getQuiz } from '../../services/quizzesService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import ExportButton from './ExportButton.jsx';
import { describeQuiz, describeShuffle } from './format.js';

const MESSAGES = {
  publish: 'Quiz published.',
  unpublish: 'Quiz unpublished. Students can no longer see it.',
  archive: 'Quiz archived.',
  restore: 'Quiz restored as a draft.',
};

/** The options of a question, or the accepted answers of one that is typed. */
function answerRows(question, showAnswers) {
  if (question.type !== 'fill_blank') {
    return question.options.map(({ id, text }) => ({
      id,
      text,
      note: showAnswers && id === question.correctOptionId ? 'Correct answer' : null,
    }));
  }
  if (!showAnswers) return [];
  return question.acceptedAnswers.map((text) => ({ id: text, text, note: 'Accepted answer' }));
}

function QuestionPreview({ question, number, showAnswers }) {
  const rows = answerRows(question, showAnswers);
  return (
    <li>
      <Card>
        <p className="text-ink-500">
          Question {number}, {question.points} {question.points === 1 ? 'point' : 'points'}
        </p>
        <p className="mt-1 whitespace-pre-line text-lg font-semibold text-ink-900 [overflow-wrap:anywhere]">
          {question.prompt}
        </p>
        {question.type === 'fill_blank' && (
          <p className="mt-2 text-ink-700">Students type their answer.</p>
        )}
        {question.type === 'essay' && (
          <p className="mt-2 text-ink-700">Students write an answer, which is graded by hand.</p>
        )}
        {rows.length > 0 && (
          <ul className="mt-3 space-y-2">
            {rows.map(({ id, text, note }) => (
              <li
                key={id}
                className={`flex justify-between gap-3 rounded-lg px-4 py-3 ring-1 ring-inset ${
                  note ? 'bg-success-50 text-success-700 ring-success-600/30' : 'ring-ink-200'
                }`}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
                {note && <span className="shrink-0 font-semibold">{note}</span>}
              </li>
            ))}
          </ul>
        )}
        {showAnswers && question.explanation && (
          <p className="mt-3 whitespace-pre-line text-ink-700">{question.explanation}</p>
        )}
      </Card>
    </li>
  );
}

function QuizPreview({ quiz, basePath, lessonPath, resultsPath, reload }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const shuffled = describeShuffle(quiz);
  const attempts = `${quiz.maxAttempts} ${quiz.maxAttempts === 1 ? 'attempt' : 'attempts'} allowed`;

  return (
    <div className="space-y-4">
      <BackLink to={basePath}>Quizzes</BackLink>
      <PublishBar
        item={quiz}
        noun="quiz"
        hint={
          quiz.status === 'published' && quiz.lesson.status !== 'published'
            ? 'Students can see this quiz once its lesson is published.'
            : 'Preview of the quiz.'
        }
        editPath={`${basePath}/${quiz.id}/edit`}
        messages={MESSAGES}
        changeStatus={changeQuizStatus}
        onChanged={reload}
      />

      <Card>
        <Link
          to={`${lessonPath}/${quiz.lesson.id}`}
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 [overflow-wrap:anywhere] hover:underline"
        >
          {quiz.lesson.title}
        </Link>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {quiz.title}
        </h1>
        <p className="mt-2 text-ink-700">{describeQuiz(quiz)}</p>
        <p className="text-ink-700">
          {quiz.passingScorePercent}% to pass, {attempts}, answers{' '}
          {quiz.showAnswersAfterSubmit ? 'shown' : 'not shown'} after submission
        </p>
        {quiz.awardsCertificate && (
          <p className="text-ink-700">Students who pass get a certificate.</p>
        )}
        {quiz.questionsPerAttempt && (
          <p className="text-ink-700">
            Each attempt asks {quiz.questionsPerAttempt} of the {quiz.questions.length} questions
            below, chosen at random.
          </p>
        )}
        {shuffled && (
          <p className="text-ink-700">{shuffled} for each attempt. Below is the order you wrote.</p>
        )}
        {quiz.instructions && (
          <p className="mt-4 whitespace-pre-line text-ink-900">{quiz.instructions}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink
            icon={ChartColumn}
            variant="secondary"
            size="sm"
            to={`${resultsPath}?quizId=${quiz.id}`}
          >
            View results
          </ButtonLink>
          <ButtonLink
            icon={ChartLine}
            variant="secondary"
            size="sm"
            to={`${basePath}/${quiz.id}/analytics`}
          >
            Question analysis
          </ButtonLink>
          {quiz.questions.length > 0 && (
            <ExportButton title={quiz.title} questions={quiz.questions} />
          )}
        </div>
      </Card>

      {quiz.questions.length === 0 ? (
        <EmptyState title="No questions yet">Edit the quiz to add some.</EmptyState>
      ) : (
        <>
          <CheckboxField
            label="Show correct answers"
            checked={showAnswers}
            onChange={(event) => setShowAnswers(event.target.checked)}
          />
          <ol aria-label="Questions" className="space-y-4">
            {quiz.questions.map((question, index) => (
              <QuestionPreview
                key={question.id}
                question={question}
                number={index + 1}
                showAnswers={showAnswers}
              />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

/** Teacher/admin view of one quiz with publishing controls. */
export default function QuizPreviewPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  return (
    <ResourceLoader key={id} fetcher={getQuiz} id={id} noun="quiz">
      {(quiz, reload) => (
        <QuizPreview
          quiz={quiz}
          basePath={`/${role}/quizzes`}
          lessonPath={`/${role}/lessons`}
          resultsPath={`/${role}/results`}
          reload={reload}
        />
      )}
    </ResourceLoader>
  );
}
