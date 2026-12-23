import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChartLine,
  KeyRound,
  Pencil,
  Trophy,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import DataList from '../../components/DataList.jsx';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import Toast from '../../components/ui/Toast.jsx';
import {
  archiveClass,
  getClass,
  removeStudent,
  resetStudentPassword,
  restoreClass,
} from '../../services/classesService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import AddStudentsDialog from './AddStudentsDialog.jsx';
import ClassFormDialog from './ClassFormDialog.jsx';
import CreateStudentDialog from './CreateStudentDialog.jsx';
import TemporaryPasswordDialog from './TemporaryPasswordDialog.jsx';
import { classTitle, countStudents } from './format.js';

function ClassDetail({ item, role, reload }) {
  // { type: 'edit' | 'add' | 'create' | 'archive' | 'remove' | 'reset' | 'password', ...details }
  const [dialog, setDialog] = useState(null);
  const [flash, setFlash] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState(null);

  const title = classTitle(item);
  const closeDialog = () => setDialog(null);
  function finish(message) {
    closeDialog();
    setFlash(message);
    reload();
  }

  async function restore() {
    setRestoring(true);
    setRestoreError(null);
    try {
      await restoreClass(item.id);
      finish('Class restored.');
    } catch (error) {
      setRestoreError(error.message);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <BackLink to={`/${role}/classes`}>Classes</BackLink>
        <PageHeader
          title={title}
          description={
            role === 'admin'
              ? `${countStudents(item.studentCount)}, taught by ${item.teacher?.name ?? 'a former user'}`
              : countStudents(item.studentCount)
          }
        >
          {!item.isArchived && (
            <div className="flex flex-wrap gap-2">
              <Button icon={Archive} variant="ghost" onClick={() => setDialog({ type: 'archive' })}>
                Archive
              </Button>
              <Button icon={Pencil} variant="secondary" onClick={() => setDialog({ type: 'edit' })}>
                Edit
              </Button>
              <Button icon={UserPlus} onClick={() => setDialog({ type: 'add' })}>
                Add students
              </Button>
            </div>
          )}
        </PageHeader>
      </div>

      <div className="flex flex-wrap gap-2">
        <ButtonLink
          icon={ChartLine}
          variant="secondary"
          size="sm"
          to={`/${role}/classes/${item.id}/analytics`}
        >
          Class progress
        </ButtonLink>
        {item.hasLeaderboard && (
          <ButtonLink
            icon={Trophy}
            variant="secondary"
            size="sm"
            to={`/${role}/classes/${item.id}/leaderboard`}
          >
            Leaderboard
          </ButtonLink>
        )}
      </div>

      {item.isArchived && (
        <Alert tone="warning" title="This class is archived">
          <p>Students no longer see it. Restore it to make changes.</p>
          <Button
            icon={ArchiveRestore}
            variant="secondary"
            size="sm"
            className="mt-2"
            disabled={restoring}
            onClick={restore}
          >
            {restoring ? 'Restoring…' : 'Restore class'}
          </Button>
        </Alert>
      )}
      {restoreError && <Alert tone="error">{restoreError}</Alert>}

      {item.students.length === 0 ? (
        <EmptyState title="No students yet">
          {!item.isArchived && 'Add the students who belong to this class.'}
        </EmptyState>
      ) : (
        <DataList
          label="Students"
          rows={item.students}
          titleHeader="Student"
          title={(student) => <p className="font-semibold text-ink-900">{student.name}</p>}
          columns={[]}
          badgeHeader="Account"
          badge={(student) => (
            <StatusBadge tone={student.isActive ? 'success' : 'neutral'}>
              {student.isActive ? 'Active' : 'Deactivated'}
            </StatusBadge>
          )}
          actions={
            item.isArchived
              ? undefined
              : (student) => (
                  <>
                    {student.canResetPassword && (
                      <Button
                        icon={KeyRound}
                        variant="ghost"
                        size="sm"
                        aria-label={`Reset password of ${student.name}`}
                        onClick={() => setDialog({ type: 'reset', student })}
                      >
                        Reset password
                      </Button>
                    )}
                    <Button
                      icon={UserMinus}
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${student.name}`}
                      onClick={() => setDialog({ type: 'remove', student })}
                    >
                      Remove
                    </Button>
                  </>
                )
          }
        />
      )}

      <Toast message={flash} onDismiss={() => setFlash(null)} />

      {dialog?.type === 'edit' && (
        <ClassFormDialog item={item} onClose={closeDialog} onSaved={() => finish('Class saved.')} />
      )}
      {dialog?.type === 'add' && (
        <AddStudentsDialog
          classId={item.id}
          initialSearch={dialog.search}
          onClose={closeDialog}
          onAdded={(count) => finish(`${countStudents(count)} added.`)}
          onCreateNew={() => setDialog({ type: 'create' })}
        />
      )}
      {dialog?.type === 'create' && (
        <CreateStudentDialog
          classId={item.id}
          onClose={closeDialog}
          onSearch={(search) => setDialog({ type: 'add', search })}
          onCreated={(created) =>
            setDialog({
              type: 'password',
              ...created,
              message: `${created.student.name} was created and added.`,
            })
          }
        />
      )}
      {dialog?.type === 'password' && (
        <TemporaryPasswordDialog
          student={dialog.student}
          temporaryPassword={dialog.temporaryPassword}
          onDone={() => finish(dialog.message)}
        />
      )}
      {dialog?.type === 'reset' && (
        <ConfirmDialog
          open
          title="Reset password?"
          description={`${dialog.student.name} will be signed out everywhere and needs the new temporary password to sign in again.`}
          confirmLabel="Reset password"
          confirmIcon={KeyRound}
          onClose={closeDialog}
          onConfirm={async () => {
            const result = await resetStudentPassword(item.id, dialog.student.id);
            setDialog({
              type: 'password',
              ...result,
              message: `Password of ${result.student.name} was reset.`,
            });
          }}
        />
      )}
      {dialog?.type === 'archive' && (
        <ConfirmDialog
          open
          title="Archive class?"
          description={`Students will no longer see ${title}. Lessons given only to this class are hidden too. You can restore it later with the same students.`}
          confirmLabel="Archive"
          confirmIcon={Archive}
          tone="danger"
          onClose={closeDialog}
          onConfirm={async () => {
            await archiveClass(item.id);
            finish('Class archived.');
          }}
        />
      )}
      {dialog?.type === 'remove' && (
        <ConfirmDialog
          open
          title="Remove student?"
          description={`${dialog.student.name} will leave ${title} and lose access to lessons given only to it. Their quiz results are kept.`}
          confirmLabel="Remove"
          confirmIcon={UserMinus}
          tone="danger"
          onClose={closeDialog}
          onConfirm={async () => {
            await removeStudent(item.id, dialog.student.id);
            finish(`${dialog.student.name} was removed.`);
          }}
        />
      )}
    </div>
  );
}

/** One class with its students, for its teacher or an admin. */
export default function ClassPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  return (
    <ResourceLoader key={id} fetcher={getClass} id={id} noun="class">
      {(item, reload) => <ClassDetail item={item} role={role} reload={reload} />}
    </ResourceLoader>
  );
}
