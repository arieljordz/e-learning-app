import { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useSelector } from 'react-redux';
import DataList from '../../components/DataList.jsx';
import FilterBar from '../../components/FilterBar.jsx';
import LoadError from '../../components/LoadError.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Menu from '../../components/ui/Menu.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import TextField from '../../components/ui/TextField.jsx';
import Toast from '../../components/ui/Toast.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { archiveSubject, listSubjects, restoreSubject } from '../../services/subjectsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import SubjectFormDialog from './SubjectFormDialog.jsx';

const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

/** Shared subject catalog. Teachers change their own subjects; admins change any. */
export default function SubjectsPage() {
  const user = useSelector(selectCurrentUser);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ status: 'active', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useApiQuery(listSubjects, { ...filters, q, limit: 20 });
  const [dialog, setDialog] = useState(null); // { type: 'form' | 'archive' | 'restore', subject? }
  const [flash, setFlash] = useState(null);

  const closeDialog = () => setDialog(null);
  function finish(message) {
    closeDialog();
    setFlash(message);
    reload();
  }

  const subjects = data?.items ?? [];
  const archiving = dialog?.type === 'archive';
  const canManage = (subject) => user?.role === 'admin' || subject.createdBy?.id === user?.id;
  const menuItems = (subject) => {
    const change = subject.isArchived ? 'Restore' : 'Archive';
    return [
      {
        text: change,
        icon: subject.isArchived ? ArchiveRestore : Archive,
        label: `${change} ${subject.name}`,
        tone: subject.isArchived ? 'default' : 'danger',
        onSelect: () => setDialog({ type: subject.isArchived ? 'restore' : 'archive', subject }),
      },
    ];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects"
        description="Subjects group lessons and are shared by all teachers."
      >
        <Button icon={Plus} onClick={() => setDialog({ type: 'form' })}>
          New subject
        </Button>
      </PageHeader>

      <FilterBar
        activeCount={filters.status === 'active' ? 0 : 1}
        search={
          <TextField
            label="Search"
            type="search"
            placeholder="Subject name"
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

      {status === 'loading' && <Skeleton label="Loading subjects" />}
      {status === 'error' && (
        <LoadError title="Couldn't load subjects" error={error} onRetry={reload} />
      )}
      {data && subjects.length === 0 && (
        <EmptyState title="No subjects found">
          {q || filters.status === 'archived'
            ? 'Try a different search or filter.'
            : 'Create the first subject to start adding lessons.'}
        </EmptyState>
      )}
      {subjects.length > 0 && (
        <div>
          <DataList
            label="Subjects"
            rows={subjects}
            titleHeader="Name"
            title={(subject) => (
              <>
                <p className="font-semibold text-ink-900">{subject.name}</p>
                {subject.description && <p className="text-ink-700">{subject.description}</p>}
              </>
            )}
            columns={[
              {
                header: 'Created by',
                cell: (subject) => subject.createdBy?.name ?? 'a former user',
              },
            ]}
            actions={(subject) =>
              canManage(subject) && (
                <>
                  <Button
                    icon={Pencil}
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${subject.name}`}
                    onClick={() => setDialog({ type: 'form', subject })}
                  >
                    Edit
                  </Button>
                  <Menu label={`More actions for ${subject.name}`} items={menuItems(subject)} />
                </>
              )
            }
          />
          <Pagination
            label="Subjects pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}

      <Toast message={flash} onDismiss={() => setFlash(null)} />

      {dialog?.type === 'form' && (
        <SubjectFormDialog
          subject={dialog.subject}
          onClose={closeDialog}
          onSaved={(subject) => finish(`Saved ${subject.name}.`)}
        />
      )}
      {(archiving || dialog?.type === 'restore') && (
        <ConfirmDialog
          open
          title={archiving ? 'Archive subject?' : 'Restore subject?'}
          description={
            archiving
              ? `Lessons already published in ${dialog.subject.name} stay available, but no new ones can be added.`
              : `Teachers will be able to add lessons to ${dialog.subject.name} again.`
          }
          confirmLabel={archiving ? 'Archive' : 'Restore'}
          confirmIcon={archiving ? Archive : ArchiveRestore}
          tone={archiving ? 'danger' : 'primary'}
          onClose={closeDialog}
          onConfirm={async () => {
            const change = archiving ? archiveSubject : restoreSubject;
            const subject = await change(dialog.subject.id);
            finish(`${subject.name} was ${archiving ? 'archived' : 'restored'}.`);
          }}
        />
      )}
    </div>
  );
}
