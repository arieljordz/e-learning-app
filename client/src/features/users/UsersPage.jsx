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
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { setUserStatus } from '../../services/usersService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { ROLE_LABELS } from '../auth/roles.js';
import ResetPasswordDialog from './ResetPasswordDialog.jsx';
import UserFormDialog from './UserFormDialog.jsx';
import { useUsers } from './useUsers.js';

const PAGE_SIZE = 20;

const ROLE_FILTERS = [
  { value: '', label: 'All roles' },
  { value: 'admin', label: 'Admins' },
  { value: 'teacher', label: 'Teachers' },
  { value: 'student', label: 'Students' },
];

const STATUS_FILTERS = [
  { value: '', label: 'Any status' },
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

export default function UsersPage() {
  const currentUser = useSelector(selectCurrentUser);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ role: '', isActive: '', page: 1 });
  const q = useDebouncedValue(search.trim(), 300);
  const { status, data, error, reload } = useUsers({ ...filters, q, limit: PAGE_SIZE });

  const [dialog, setDialog] = useState(null); // { type: 'create'|'edit'|'reset'|'status', user? }
  const [flash, setFlash] = useState(null);

  const closeDialog = () => setDialog(null);
  const updateFilter = (name) => (event) =>
    setFilters((current) => ({ ...current, [name]: event.target.value, page: 1 }));

  function finish(message) {
    closeDialog();
    setFlash(message);
    reload();
  }

  const users = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Users</h1>
          <p className="mt-1 text-sm text-ink-500">Create accounts and manage access.</p>
        </div>
        <Button onClick={() => setDialog({ type: 'create' })}>New user</Button>
      </div>

      {flash && (
        <Alert tone="success" onDismiss={() => setFlash(null)}>
          {flash}
        </Alert>
      )}

      <Card>
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem_12rem]">
          <TextField
            label="Search"
            type="search"
            placeholder="Name or email"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setFilters((current) => ({ ...current, page: 1 }));
            }}
          />
          <SelectField
            label="Role"
            options={ROLE_FILTERS}
            value={filters.role}
            onChange={updateFilter('role')}
          />
          <SelectField
            label="Status"
            options={STATUS_FILTERS}
            value={filters.isActive}
            onChange={updateFilter('isActive')}
          />
        </div>

        <div className="mt-6">
          {status === 'loading' && !data && <Spinner label="Loading users" />}

          {status === 'error' && (
            <Alert tone="error" title="Couldn't load users">
              <p>{error?.message}</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
                Try again
              </Button>
            </Alert>
          )}

          {data && users.length === 0 && (
            <EmptyState title="No users found">Try a different search or filter.</EmptyState>
          )}

          {users.length > 0 && (
            <div className="-mx-5 overflow-x-auto sm:mx-0">
              <table className="min-w-full text-left text-sm">
                <caption className="sr-only">Users</caption>
                <thead className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium sm:px-3">
                      Name
                    </th>
                    <th scope="col" className="px-3 py-3 font-medium">
                      Role
                    </th>
                    <th scope="col" className="px-3 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">
                      Last sign-in
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-200">
                  {users.map((user) => {
                    const isSelf = user.id === currentUser?.id;
                    const fullName = `${user.firstName} ${user.lastName}`;
                    return (
                      <tr key={user.id}>
                        <td className="px-5 py-3 sm:px-3">
                          <p className="font-medium text-ink-900">
                            {fullName}
                            {isSelf && <span className="ml-2 text-xs text-ink-500">(you)</span>}
                          </p>
                          <p className="text-ink-500">{user.email}</p>
                        </td>
                        <td className="px-3 py-3 text-ink-700">{ROLE_LABELS[user.role]}</td>
                        <td className="px-3 py-3">
                          <StatusBadge tone={user.isActive ? 'success' : 'neutral'}>
                            {user.isActive ? 'Active' : 'Inactive'}
                          </StatusBadge>
                          {user.mustChangePassword && (
                            <p className="mt-1 text-xs text-ink-500">Temporary password</p>
                          )}
                        </td>
                        <td className="hidden px-3 py-3 text-ink-500 md:table-cell">
                          {formatDateTime(user.lastLoginAt)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${fullName}`}
                              onClick={() => setDialog({ type: 'edit', user })}
                            >
                              Edit
                            </Button>
                            {!isSelf && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Set temporary password for ${fullName}`}
                                  onClick={() => setDialog({ type: 'reset', user })}
                                >
                                  Reset password
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`${user.isActive ? 'Deactivate' : 'Activate'} ${fullName}`}
                                  onClick={() => setDialog({ type: 'status', user })}
                                >
                                  {user.isActive ? 'Deactivate' : 'Activate'}
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data && users.length > 0 && (
            <Pagination
              label="Users pagination"
              pagination={data.pagination}
              onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
            />
          )}
        </div>
      </Card>

      {(dialog?.type === 'create' || dialog?.type === 'edit') && (
        <UserFormDialog
          key={dialog.user?.id ?? 'new'}
          open
          user={dialog.user}
          isSelf={dialog.user?.id === currentUser?.id}
          onClose={closeDialog}
          onSaved={(user, created) =>
            finish(
              created
                ? `Created ${user.email}. Share the temporary password with them securely.`
                : `Saved ${user.email}.`,
            )
          }
        />
      )}

      {dialog?.type === 'reset' && (
        <ResetPasswordDialog
          open
          user={dialog.user}
          onClose={closeDialog}
          onSaved={(user) => finish(`Temporary password set for ${user.email}.`)}
        />
      )}

      {dialog?.type === 'status' && (
        <ConfirmDialog
          open
          title={dialog.user.isActive ? 'Deactivate account?' : 'Activate account?'}
          description={
            dialog.user.isActive
              ? `${dialog.user.email} will be signed out everywhere and won't be able to sign in.`
              : `${dialog.user.email} will be able to sign in again.`
          }
          confirmLabel={dialog.user.isActive ? 'Deactivate' : 'Activate'}
          tone={dialog.user.isActive ? 'danger' : 'primary'}
          onClose={closeDialog}
          onConfirm={async () => {
            const user = await setUserStatus(dialog.user.id, !dialog.user.isActive);
            finish(`${user.email} is now ${user.isActive ? 'active' : 'inactive'}.`);
          }}
        />
      )}
    </div>
  );
}
