import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';
import PublishBar from '../../components/PublishBar.jsx';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { changeQuizStatus, getQuiz } from '../../services/quizzesService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { describeQuiz } from './format.js';

const MESSAGES = {
  publish: 'Quiz published.',
  unpublish: 'Quiz unpublished. Students can no longer see it.',
  archive: 'Quiz archived.',
  restore: 'Quiz restored as a draft.',
};

function QuestionPreview({ question, number, showAnswers }) {
  return (
    <li>
      <Card>
        <p className="text-sm text-ink-500">
          Question {number} · {question.points} {question.points === 1 ? 'point' : 'points'}
        </p>
        <p className="mt-1 whitespace-pre-line font-medium text-ink-900">{question.prompt}</p>
        <ul className="mt-3 space-y-2">
          {question.options.map((option) => {
            const correct = showAnswers && option.id === question.correctOptionId;
            return (
              <li
                key={option.id}
                className={`flex justify-between gap-3 rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${
                  correct ? 'bg-success-50 text-success-700 ring-success-600/30' : 'ring-ink-200'
                }`}
              >
                <span>{option.text}</span>
                {correct && <span className="shrink-0 font-medium">Correct answer</span>}
              </li>
            );
          })}
        </ul>
        {showAnswers && question.explanation && (
          <p className="mt-3 whitespace-pre-line text-sm text-ink-700">{question.explanation}</p>
        )}
      </Card>
    </li>
  );
}

function QuizPreview({ quiz, basePath, lessonPath, resultsPath, reload }) {
  const [showAnswers, setShowAnswers] = useState(false);
  const attempts = `${quiz.maxAttempts} ${quiz.maxAttempts === 1 ? 'attempt' : 'attempts'} allowed`;

  return (
    <div className="space-y-6">
      <Link
        to={basePath}
        className="inline-block text-sm font-medium text-brand-700 hover:underline"
      >
        Back to quizzes
      </Link>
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
          className="text-sm font-medium text-brand-700 hover:underline"
        >
          {quiz.lesson.title}
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-900 [overflow-wrap:anywhere]">
          {quiz.title}
        </h1>
        <p className="mt-2 text-sm text-ink-700">{describeQuiz(quiz)}</p>
        <p className="text-sm text-ink-700">
          {quiz.passingScorePercent}% to pass · {attempts} · Answers{' '}
          {quiz.showAnswersAfterSubmit ? 'shown' : 'not shown'} after submission
        </p>
        {quiz.instructions && (
          <p className="mt-4 whitespace-pre-line text-ink-900">{quiz.instructions}</p>
        )}
        <ButtonLink
          variant="secondary"
          size="sm"
          className="mt-4"
          to={`${resultsPath}?quizId=${quiz.id}`}
        >
          View results
        </ButtonLink>
      </Card>

      {quiz.questions.length === 0 ? (
        <EmptyState title="No questions yet">Edit the quiz to add some.</EmptyState>
      ) : (
        <>
          <label className="flex items-center gap-2 text-sm text-ink-900">
            <input
              type="checkbox"
              className="size-4 accent-brand-600"
              checked={showAnswers}
              onChange={(event) => setShowAnswers(event.target.checked)}
            />
            Show correct answers
          </label>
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
