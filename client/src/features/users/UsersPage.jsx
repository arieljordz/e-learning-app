import { useState } from 'react';
import { KeyRound, Pencil, UserCheck, UserPlus, UserX } from 'lucide-react';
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
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import TextField from '../../components/ui/TextField.jsx';
import Toast from '../../components/ui/Toast.jsx';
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

const fullName = (user) => `${user.firstName} ${user.lastName}`;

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
  const isSelf = (user) => user.id === currentUser?.id;
  const menuItems = (user) => {
    const change = user.isActive ? 'Deactivate' : 'Activate';
    return [
      {
        text: 'Reset password',
        icon: KeyRound,
        label: `Set temporary password for ${fullName(user)}`,
        onSelect: () => setDialog({ type: 'reset', user }),
      },
      {
        text: change,
        icon: user.isActive ? UserX : UserCheck,
        label: `${change} ${fullName(user)}`,
        tone: user.isActive ? 'danger' : 'default',
        onSelect: () => setDialog({ type: 'status', user }),
      },
    ];
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Create accounts and manage access.">
        <Button icon={UserPlus} onClick={() => setDialog({ type: 'create' })}>
          New user
        </Button>
      </PageHeader>

      <FilterBar
        activeCount={[filters.role, filters.isActive].filter(Boolean).length}
        search={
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
        }
      >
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
      </FilterBar>

      {status === 'loading' && !data && <Skeleton label="Loading users" />}
      {status === 'error' && (
        <LoadError title="Couldn't load users" error={error} onRetry={reload} />
      )}
      {data && users.length === 0 && (
        <EmptyState title="No users found">Try a different search or filter.</EmptyState>
      )}
      {users.length > 0 && (
        <div>
          <DataList
            label="Users"
            rows={users}
            titleHeader="Name"
            title={(user) => (
              <>
                <p className="font-semibold text-ink-900">
                  {fullName(user)}
                  {isSelf(user) && <span className="font-normal text-ink-500"> (you)</span>}
                </p>
                <p className="text-sm text-ink-500">{user.email}</p>
              </>
            )}
            columns={[
              { header: 'Role', cell: (user) => ROLE_LABELS[user.role] },
              {
                header: 'Last sign-in',
                cell: (user) => formatDateTime(user.lastLoginAt),
                wideOnly: true,
              },
            ]}
            badgeHeader="Status"
            badge={(user) => (
              <>
                <StatusBadge tone={user.isActive ? 'success' : 'neutral'}>
                  {user.isActive ? 'Active' : 'Inactive'}
                </StatusBadge>
                {user.mustChangePassword && (
                  <p className="mt-1 text-sm text-ink-500">Temporary password</p>
                )}
              </>
            )}
            actions={(user) => (
              <>
                <Button
                  icon={Pencil}
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit ${fullName(user)}`}
                  onClick={() => setDialog({ type: 'edit', user })}
                >
                  Edit
                </Button>
                {isSelf(user) ? (
                  // Keeps the Edit buttons aligned.
                  <span className="hidden w-11 md:block" />
                ) : (
                  <Menu label={`More actions for ${fullName(user)}`} items={menuItems(user)} />
                )}
              </>
            )}
          />
          <Pagination
            label="Users pagination"
            pagination={data.pagination}
            onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
          />
        </div>
      )}

      <Toast message={flash} onDismiss={() => setFlash(null)} />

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
          confirmIcon={dialog.user.isActive ? UserX : UserCheck}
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
