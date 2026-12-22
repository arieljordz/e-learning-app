import { useState } from 'react';
import { useSelector } from 'react-redux';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import TextField from '../../components/ui/TextField.jsx';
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Subjects</h1>
          <p className="mt-1 text-sm text-ink-500">
            Subjects group lessons and are shared by all teachers.
          </p>
        </div>
        <Button onClick={() => setDialog({ type: 'form' })}>New subject</Button>
      </div>

      {flash && (
        <Alert tone="success" onDismiss={() => setFlash(null)}>
          {flash}
        </Alert>
      )}

      <Card>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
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
          <SelectField
            label="Status"
            options={STATUS_FILTERS}
            value={filters.status}
            onChange={(event) => setFilters({ status: event.target.value, page: 1 })}
          />
        </div>

        <div className="mt-6">
          {status === 'loading' && <Spinner label="Loading subjects" />}
          {status === 'error' && (
            <Alert tone="error" title="Couldn't load subjects">
              <p>{error.message}</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
                Try again
              </Button>
            </Alert>
          )}
          {data && subjects.length === 0 && (
            <EmptyState title="No subjects found">
              {q || filters.status === 'archived'
                ? 'Try a different search or filter.'
                : 'Create the first subject to start adding lessons.'}
            </EmptyState>
          )}
          {subjects.length > 0 && (
            <>
              <ul aria-label="Subjects" className="divide-y divide-ink-200">
                {subjects.map((subject) => {
                  const canManage = user?.role === 'admin' || subject.createdBy?.id === user?.id;
                  return (
                    <li
                      key={subject.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
                    >
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="font-medium text-ink-900">{subject.name}</p>
                        {subject.description && (
                          <p className="text-sm text-ink-700">{subject.description}</p>
                        )}
                        <p className="text-xs text-ink-500">
                          Created by {subject.createdBy?.name ?? 'a former user'}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Edit ${subject.name}`}
                            onClick={() => setDialog({ type: 'form', subject })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`${subject.isArchived ? 'Restore' : 'Archive'} ${subject.name}`}
                            onClick={() =>
                              setDialog({
                                type: subject.isArchived ? 'restore' : 'archive',
                                subject,
                              })
                            }
                          >
                            {subject.isArchived ? 'Restore' : 'Archive'}
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Pagination
                label="Subjects pagination"
                pagination={data.pagination}
                onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
              />
            </>
          )}
        </div>
      </Card>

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
