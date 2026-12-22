import { useSelector } from 'react-redux';
import { useParams, useSearchParams } from 'react-router';
import LoadError from '../../components/LoadError.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getQuizAnalytics } from '../../services/analyticsService.js';
import { listClasses } from '../../services/classesService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { classTitle } from '../classes/format.js';
import { formatDuration } from '../quizzes/format.js';
import { QUESTION_TYPE_LABELS } from '../quizzes/labels.js';
import { formatAverage } from './format.js';

const CLASS_QUERY = { limit: 100 };

/** A labelled bar with its value written out. */
function BarRow({ label, value, percent }) {
  return (
    <li>
      <div className="flex justify-between gap-3">
        <span className="min-w-0 text-ink-900 [overflow-wrap:anywhere]">{label}</span>
        <span className="shrink-0 tabular-nums text-ink-700">{value}</span>
      </div>
      <ProgressBar percent={percent} />
    </li>
  );
}

function QuestionAnalysis({ question }) {
  const { type, prompt, askedCount, answeredCount, correctCount, averageScore } = question;
  const { options, wrongAnswers } = question;
  const skipped = askedCount - answeredCount;
  return (
    <li>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm text-ink-500">{QUESTION_TYPE_LABELS[type]}</p>
            <h3 className="whitespace-pre-line text-lg font-semibold text-ink-900 [overflow-wrap:anywhere]">
              {prompt}
            </h3>
          </div>
          <p>
            <span className="text-3xl font-extrabold tabular-nums text-ink-900">
              {formatAverage(averageScore)}
            </span>{' '}
            <span className="text-ink-500">average score</span>
          </p>
        </div>
        <p className="mt-1 text-ink-700">
          {averageScore === null
            ? 'Waiting for grades'
            : `${correctCount} of ${askedCount} got full points`}
          {skipped > 0 && `, ${skipped} left it empty`}
        </p>
        {options.length > 0 && (
          <ul aria-label="Chosen options" className="mt-4 space-y-3">
            {options.map(({ id, text, isCorrect, count }) => (
              <BarRow
                key={id}
                label={
                  <>
                    {text}
                    {isCorrect && (
                      <span className="font-semibold text-success-700"> (correct answer)</span>
                    )}
                  </>
                }
                value={count}
                percent={(count / askedCount) * 100}
              />
            ))}
          </ul>
        )}
        {wrongAnswers.length > 0 && (
          <div className="mt-4">
            <h4 className="font-semibold text-ink-900">Most common wrong answers</h4>
            <ul className="mt-1 space-y-1">
              {wrongAnswers.map(({ text, count }) => (
                <li key={text} className="flex justify-between gap-3 text-ink-700">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
                  <span className="shrink-0 tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </li>
  );
}

function QuizAnalysis({ data }) {
  const { studentCount, scoredCount, distribution, questions } = data;
  if (studentCount === 0) {
    return (
      <EmptyState title="Nothing to analyze yet">
        The analysis appears when students finish this quiz.
      </EmptyState>
    );
  }
  const stats = [
    ['Students', studentCount],
    ['Average score', formatAverage(data.averagePercentage)],
    ['Middle score', formatAverage(data.medianPercentage)],
    ['Usual time', formatDuration(data.medianSeconds) || '0 s'],
  ];
  return (
    <>
      <Card>
        <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-ink-500">{label}</dt>
              <dd className="text-2xl font-extrabold tabular-nums text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
        {scoredCount > 0 && (
          <div className="mt-6 border-t border-ink-200 pt-5">
            <h2 id="scores-heading" className="text-xl font-bold text-ink-900">
              Students by score
            </h2>
            <ul aria-labelledby="scores-heading" className="mt-3 space-y-3">
              {distribution.map(({ from, to, count }) => (
                <BarRow
                  key={from}
                  label={to === 100 ? `${from}% to 100%` : `${from}% to under ${to}%`}
                  value={count}
                  percent={(count / scoredCount) * 100}
                />
              ))}
            </ul>
          </div>
        )}
      </Card>
      <section aria-labelledby="questions-heading" className="space-y-3">
        <h2 id="questions-heading" className="text-xl font-bold text-ink-900">
          Questions, hardest first
        </h2>
        <ol aria-labelledby="questions-heading" className="space-y-4">
          {questions.map((question) => (
            <QuestionAnalysis key={question.id} question={question} />
          ))}
        </ol>
      </section>
    </>
  );
}

/** How students did on each question of a quiz. The class is in the address. */
export default function QuizAnalyticsPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const [params, setParams] = useSearchParams();
  const classId = params.get('classId') ?? '';
  const classes = useApiQuery(listClasses, CLASS_QUERY);
  const { status, data, error, reload } = useApiQuery(getQuizAnalytics, { quizId: id, classId });

  const options = [
    { value: '', label: 'All students' },
    ...(classes.data?.items ?? []).map((item) => ({ value: item.id, label: classTitle(item) })),
  ];
  // Archived classes are not in the list but can be opened from a link.
  if (classId && !options.some(({ value }) => value === classId)) {
    options.push({ value: classId, label: 'Selected class' });
  }

  return (
    <div className="space-y-6">
      <div>
        <BackLink to={`/${role}/results?quizId=${id}`}>Results</BackLink>
        <PageHeader
          title={data ? data.quiz.title : 'Question analysis'}
          description="Question analysis, from each student’s first attempt."
        />
      </div>
      <SelectField
        label="Class"
        options={options}
        value={classId}
        onChange={(event) =>
          setParams(event.target.value ? { classId: event.target.value } : {}, { replace: true })
        }
      />
      {status === 'loading' && <Skeleton label="Loading analysis" />}
      {status === 'error' && (
        <LoadError title="Couldn't load the analysis" error={error} onRetry={reload} />
      )}
      {status === 'success' && <QuizAnalysis data={data} />}
    </div>
  );
}
