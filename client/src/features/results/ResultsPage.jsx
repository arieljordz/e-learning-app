import { useState } from 'react';
import { Users } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router';
import DataList from '../../components/DataList.jsx';
import FilterBar from '../../components/FilterBar.jsx';
import LoadError from '../../components/LoadError.jsx';
import TitleLink from '../../components/TitleLink.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listQuizzes } from '../../services/quizzesService.js';
import { listResults } from '../../services/reportsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { describeEnd, formatScore } from './format.js';
import QuizSummary from './QuizSummary.jsx';
import { OutcomeBadge } from './ScoreCard.jsx';

const QUIZ_QUERY = { limit: 100 };

/** Each value is the filter it sets, as "name=value". */
const OUTCOMES = [
  { value: '', label: 'Any result' },
  { value: 'needsGrading=true', label: 'Waiting for grade' },
  { value: 'passed=true', label: 'Passed' },
  { value: 'passed=false', label: 'Not passed' },
];

/**
 * Results of a teacher's quizzes, or of every quiz for an admin. Filters are in
 * the address, so links and the Back button keep them; the name search is not,
 * to keep student names out of the browser history.
 */
export default function ResultsPage() {
  const { role } = useSelector(selectCurrentUser);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);
  const quizId = params.get('quizId') ?? '';
  const studentId = params.get('studentId') ?? '';
  const passed = params.get('passed') ?? '';
  const needsGrading = params.get('needsGrading') ?? '';
  const outcome =
    (needsGrading && `needsGrading=${needsGrading}`) || (passed && `passed=${passed}`) || '';
  const page = Number(params.get('page')) || 1;

  const quizzes = useApiQuery(listQuizzes, QUIZ_QUERY);
  const { status, data, error, reload } = useApiQuery(listResults, {
    quizId,
    studentId,
    passed,
    needsGrading,
    q,
    page,
    limit: 20,
  });
  const items = data?.items ?? [];

  /** Change these filters; anything but paging starts again at page 1. */
  function setFilters(filters) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [name, value] of Object.entries(filters)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: true },
    );
  }
  const setFilter = (name, value) => setFilters({ [name]: value });

  function setOutcome(value) {
    const [name, setting] = value.split('=');
    setFilters({ passed: '', needsGrading: '', ...(name && { [name]: setting }) });
  }

  const quizOptions = [
    { value: '', label: 'All quizzes' },
    ...(quizzes.data?.items ?? []).map(({ id, title }) => ({ value: id, label: title })),
  ];
  // Archived quizzes are not in the list but can be opened from a link.
  if (quizId && !quizOptions.some(({ value }) => value === quizId)) {
    const title = items.find(({ quiz }) => quiz.id === quizId)?.quiz.title;
    quizOptions.push({ value: quizId, label: title ?? 'Selected quiz' });
  }
  const studentName = items.find(({ student }) => student?.id === studentId)?.student.name;
  const filtered = Boolean(quizId || studentId || outcome || q);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Results"
        description={
          role === 'admin'
            ? 'Finished attempts on every quiz.'
            : 'Finished attempts on your quizzes.'
        }
      />

      {quizId && <QuizSummary key={quizId} quizId={quizId} />}

      <FilterBar
        activeCount={[quizId, outcome].filter(Boolean).length}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Student name"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              if (page > 1) setFilter('page', '');
            }}
          />
        }
      >
        <SelectField
          label="Quiz"
          options={quizOptions}
          value={quizId}
          onChange={(event) => setFilter('quizId', event.target.value)}
        />
        <SelectField
          label="Result"
          options={OUTCOMES}
          value={outcome}
          onChange={(event) => setOutcome(event.target.value)}
        />
      </FilterBar>

      {studentId && (
        <p className="flex flex-wrap items-center gap-3 text-ink-700">
          Showing only {studentName ?? 'one student'}
          <Button
            icon={Users}
            variant="secondary"
            size="sm"
            onClick={() => setFilter('studentId', '')}
          >
            Show all students
          </Button>
        </p>
      )}

      {status === 'loading' && <Skeleton label="Loading results" />}
      {status === 'error' && (
        <LoadError title="Couldn't load results" error={error} onRetry={reload} />
      )}
      {status === 'success' && items.length === 0 && (
        <EmptyState title={filtered ? 'No results found' : 'No results yet'}>
          {filtered
            ? 'Try a different search or filter.'
            : 'Results appear here when students finish a quiz.'}
        </EmptyState>
      )}
      {status !== 'error' && items.length > 0 && (
        <div>
          <DataList
            label="Results"
            rows={items}
            titleHeader="Student"
            title={({ id, student }) => (
              <TitleLink to={`/${role}/results/${id}`}>{student.name}</TitleLink>
            )}
            columns={[
              { header: 'Quiz', cell: ({ quiz }) => quiz.title },
              {
                header: 'Score',
                cell: ({ result }) => (
                  <span className="font-bold tabular-nums text-ink-900">{formatScore(result)}</span>
                ),
              },
              { header: 'Attempt', cell: ({ attemptNumber }) => attemptNumber, wideOnly: true },
              { header: 'Finished', cell: describeEnd, wideOnly: true },
            ]}
            badgeHeader="Result"
            badge={({ result }) => <OutcomeBadge result={result} />}
          />
          <Pagination
            label="Results pagination"
            pagination={data.pagination}
            onPageChange={(next) => setFilter('page', String(next))}
          />
        </div>
      )}
    </div>
  );
}
