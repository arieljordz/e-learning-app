import { useRef, useState } from 'react';
import { Archive, ArchiveRestore, Save, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import SaveBar from '../../components/SaveBar.jsx';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard.jsx';
import Alert from '../../components/ui/Alert.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Button from '../../components/ui/Button.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import TextAreaField from '../../components/ui/TextAreaField.jsx';
import TextField from '../../components/ui/TextField.jsx';
import { useFocusFirstError } from '../../hooks/useFocusFirstError.js';
import {
  archiveQuestionBank,
  createQuestionBank,
  getQuestionBank,
  restoreQuestionBank,
  updateQuestionBank,
} from '../../services/questionBanksService.js';
import { toFieldErrors } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import ExportButton from '../quizzes/ExportButton.jsx';
import QuestionListEditor from '../quizzes/QuestionListEditor.jsx';
import {
  changedFields,
  toFormQuestion,
  toQuestionPayload,
  validateQuestions,
  withErrorsOpen,
  withoutQuestionErrors,
} from '../quizzes/quizForm.js';

const MAX_BANK_QUESTIONS = 300;

const toForm = (bank) => ({
  title: bank?.title ?? '',
  description: bank?.description ?? '',
  questions: (bank?.questions ?? []).map(toFormQuestion),
});
const toPayload = ({ title, description, questions }) => ({
  title,
  description,
  questions: questions.map(toQuestionPayload),
});

function validate(values) {
  const errors = validateQuestions(values.questions);
  if (!values.title.trim()) errors.title = 'Required.';
  return errors;
}

function BankForm({ bank, basePath, role }) {
  const navigate = useNavigate();
  const [initial] = useState(() => toForm(bank));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  // Saved questions start collapsed, so a long list is easy to look through.
  const [openKeys, setOpenKeys] = useState(() => new Set());
  const saved = useRef(false);
  const [formRef, focusFirstError] = useFocusFirstError();
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  function showErrors(found) {
    setErrors(found);
    setOpenKeys((current) => withErrorsOpen(current, values.questions, found));
    focusFirstError();
  }

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);
    const found = validate(values);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      setFormError('Some fields need attention. They are marked below.');
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const payload = toPayload(values);
      if (!bank) {
        await createQuestionBank(payload);
      } else {
        const changes = changedFields(toPayload(initial), payload);
        if (Object.keys(changes).length > 0) await updateQuestionBank(bank.id, changes);
      }
      saved.current = true;
      navigate(basePath, { state: { flash: 'Question bank saved.' } });
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') showErrors(toFieldErrors(error.details));
      setFormError(error.message);
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-6" aria-busy={submitting}>
      <div>
        <BackLink to={basePath}>Question banks</BackLink>
        <PageHeader
          title={bank ? bank.title : 'New question bank'}
          description={
            role === 'admin' && bank
              ? `Owned by ${bank.teacher?.name ?? 'a former user'}. Quizzes get copies, so changes here never change a quiz.`
              : 'Quizzes get copies of these questions, so changes here never change a quiz.'
          }
        >
          {bank && (
            <div className="flex flex-wrap gap-2">
              {bank.questions.length > 0 && (
                <ExportButton title={bank.title} questions={bank.questions} />
              )}
              <Button icon={Archive} variant="ghost" size="sm" onClick={() => setArchiving(true)}>
                Archive
              </Button>
            </div>
          )}
        </PageHeader>
      </div>

      {formError && <Alert tone="error">{formError}</Alert>}

      <Card className="space-y-4">
        <TextField
          label="Title"
          name="title"
          maxLength={150}
          value={values.title}
          onChange={onChange}
          error={errors.title}
        />
        <TextAreaField
          label="Description (optional)"
          name="description"
          rows={2}
          maxLength={500}
          value={values.description}
          onChange={onChange}
          error={errors.description}
        />
      </Card>

      <QuestionListEditor
        questions={values.questions}
        max={MAX_BANK_QUESTIONS}
        errors={errors}
        openKeys={openKeys}
        setOpenKeys={setOpenKeys}
        onEdit={(next) =>
          setValues((current) => ({
            ...current,
            questions: current.questions.map((item) => (item.key === next.key ? next : item)),
          }))
        }
        onReorder={(update) => {
          setErrors(withoutQuestionErrors);
          setValues((current) => ({ ...current, questions: update(current.questions) }));
        }}
        copyFrom="quiz"
        copyLabel="Add from a quiz"
      />

      <SaveBar>
        <ButtonLink icon={X} variant="ghost" to={basePath}>
          Cancel
        </ButtonLink>
        <Button icon={Save} type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save question bank'}
        </Button>
      </SaveBar>

      <UnsavedChangesGuard dirty={dirty} savedRef={saved} noun="question bank" />
      {archiving && (
        <ConfirmDialog
          open
          title="Archive question bank?"
          description={`${dirty ? 'Your unsaved changes will be lost. ' : ''}You can restore it later. Quizzes keep their copies of its questions.`}
          confirmLabel="Archive"
          confirmIcon={Archive}
          tone="danger"
          onClose={() => setArchiving(false)}
          onConfirm={async () => {
            await archiveQuestionBank(bank.id);
            saved.current = true;
            navigate(basePath, { state: { flash: 'Question bank archived.' } });
          }}
        />
      )}
    </form>
  );
}

function ArchivedBank({ bank, basePath, reload }) {
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState(null);
  async function restore() {
    setRestoring(true);
    setError(null);
    try {
      await restoreQuestionBank(bank.id);
      reload();
    } catch (failure) {
      setError(failure.message);
      setRestoring(false);
    }
  }
  return (
    <div className="space-y-6">
      <div>
        <BackLink to={basePath}>Question banks</BackLink>
        <PageHeader title={bank.title} />
      </div>
      <Alert tone="warning" title="This question bank is archived">
        <p>Restore it to use or change its questions.</p>
        <Button
          icon={ArchiveRestore}
          variant="secondary"
          size="sm"
          className="mt-2"
          disabled={restoring}
          onClick={restore}
        >
          {restoring ? 'Restoring…' : 'Restore question bank'}
        </Button>
      </Alert>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/** Create a question bank, or edit the one in the URL. */
export default function QuestionBankPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const basePath = `/${role}/question-banks`;
  if (!id) return <BankForm key="new" basePath={basePath} role={role} />;
  return (
    <ResourceLoader key={id} fetcher={getQuestionBank} id={id} noun="question bank">
      {(bank, reload) =>
        bank.isArchived ? (
          <ArchivedBank bank={bank} basePath={basePath} reload={reload} />
        ) : (
          <BankForm bank={bank} basePath={basePath} role={role} />
        )
      }
    </ResourceLoader>
  );
}
