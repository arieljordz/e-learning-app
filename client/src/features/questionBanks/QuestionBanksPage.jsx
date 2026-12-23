import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router';
import DataList from '../../components/DataList.jsx';
import FilterBar from '../../components/FilterBar.jsx';
import LoadError from '../../components/LoadError.jsx';
import TitleLink from '../../components/TitleLink.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import TextField from '../../components/ui/TextField.jsx';
import Toast from '../../components/ui/Toast.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { listQuestionBanks } from '../../services/questionBanksService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';

const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

/** A teacher's own question banks, or every bank for an admin. */
export default function QuestionBanksPage() {
  const { role } = useSelector(selectCurrentUser);
  const isAdmin = role === 'admin';
  const basePath = `/${role}/question-banks`;
  const { state } = useLocation();
  const [flash, setFlash] = useState(state?.flash ?? null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ status: 'active', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listQuestionBanks, {
    ...filters,
    q,
    limit: 20,
  });
  const banks = data?.items ?? [];
  const filtered = q || filters.status === 'archived';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Question banks"
        description={
          isAdmin
            ? 'Reusable questions from every teacher.'
            : 'Questions to reuse in your quizzes. Only you and admins can see them.'
        }
      >
        <ButtonLink icon={Plus} to={`${basePath}/new`}>
          New question bank
        </ButtonLink>
      </PageHeader>

      <FilterBar
        activeCount={filters.status === 'active' ? 0 : 1}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Title"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setFilters((current) => ({ ...current, page: 1 }));
            }}
          />
        }
      >
        <SelectField
          label="Status"
          options={STATUS_FILTERS}
          value={filters.status}
          onChange={(event) => setFilters({ status: event.target.value, page: 1 })}
        />
      </FilterBar>

      {status === 'loading' && <Skeleton label="Loading question banks" />}
      {status === 'error' && (
        <LoadError title="Couldn't load question banks" error={error} onRetry={reload} />
      )}
      {data && banks.length === 0 && (
        <EmptyState title={filtered ? 'No question banks found' : 'No question banks yet'}>
          {filtered
            ? 'Try a different search or filter.'
            : 'Create one, then add its questions to any quiz.'}
        </EmptyState>
      )}
      {banks.length > 0 && (
        <div>
          <DataList
            label="Question banks"
            rows={banks}
            titleHeader="Title"
            title={(bank) => (
              <>
                <TitleLink to={`${basePath}/${bank.id}`}>{bank.title}</TitleLink>
                {bank.description && (
                  <p className="line-clamp-2 text-sm text-ink-500">{bank.description}</p>
                )}
              </>
            )}
            columns={[
              { header: 'Questions', cell: ({ questionCount }) => questionCount },
              ...(isAdmin
                ? [{ header: 'Teacher', cell: ({ teacher }) => teacher?.name ?? 'a former user' }]
                : []),
              {
                header: 'Changed',
                cell: ({ updatedAt }) => formatDateTime(updatedAt),
                wideOnly: true,
              },
            ]}
          />
          <Pagination
            label="Question banks pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}
      <Toast message={flash} onDismiss={() => setFlash(null)} />
    </div>
  );
}
