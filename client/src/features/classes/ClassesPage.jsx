import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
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
import { listClasses } from '../../services/classesService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import ClassFormDialog from './ClassFormDialog.jsx';
import { classTitle } from './format.js';

const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

/** A teacher's own classes, or every class for an admin. */
export default function ClassesPage() {
  const { role } = useSelector(selectCurrentUser);
  const isAdmin = role === 'admin';
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ status: 'active', page: 1 });
  const [creating, setCreating] = useState(false);
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listClasses, { ...filters, q, limit: 20 });

  const classes = data?.items ?? [];
  const filtered = q || filters.status === 'archived';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description={
          isAdmin
            ? 'Every class and its students.'
            : 'Group your students into classes and sections.'
        }
      >
        {!isAdmin && (
          <Button icon={Plus} onClick={() => setCreating(true)}>
            New class
          </Button>
        )}
      </PageHeader>

      <FilterBar
        activeCount={filters.status === 'active' ? 0 : 1}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Class name or section"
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

      {status === 'loading' && <Skeleton label="Loading classes" />}
      {status === 'error' && (
        <LoadError title="Couldn't load classes" error={error} onRetry={reload} />
      )}
      {data && classes.length === 0 && (
        <EmptyState title={filtered ? 'No classes found' : 'No classes yet'}>
          {filtered && 'Try a different search or filter.'}
          {!filtered &&
            (isAdmin
              ? 'Classes appear here once teachers create them.'
              : 'Create your first class, then add students to it.')}
        </EmptyState>
      )}
      {classes.length > 0 && (
        <div>
          <DataList
            label="Classes"
            rows={classes}
            titleHeader="Class"
            title={(item) => (
              <TitleLink to={`/${role}/classes/${item.id}`}>{classTitle(item)}</TitleLink>
            )}
            columns={[
              { header: 'Students', cell: (item) => item.studentCount },
              ...(isAdmin
                ? [{ header: 'Teacher', cell: (item) => item.teacher?.name ?? 'a former user' }]
                : []),
            ]}
          />
          <Pagination
            label="Classes pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}

      {creating && (
        <ClassFormDialog
          onClose={() => setCreating(false)}
          onSaved={(item) => navigate(`/${role}/classes/${item.id}`)}
        />
      )}
    </div>
  );
}
