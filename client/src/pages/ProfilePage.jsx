import { useState } from 'react';
import { LogOut, Save } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { buttonClass } from '../components/ui/buttonClass.js';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import TextField from '../components/ui/TextField.jsx';
import AppearanceField from '../features/appearance/AppearanceField.jsx';
import ChangePasswordForm from '../features/auth/ChangePasswordForm.jsx';
import { selectCurrentUser, signOut, userUpdated } from '../features/auth/authSlice.js';
import { ROLE_LABELS } from '../features/auth/roles.js';
import { profileSchema } from '../features/auth/schemas.js';
import InstallButton from '../features/install/InstallButton.jsx';
import { updateProfile } from '../services/authService.js';
import { toFieldErrors } from '../utils/forms.js';

function ProfileForm({ user }) {
  const dispatch = useDispatch();
  const [values, setValues] = useState({ firstName: user.firstName, lastName: user.lastName });
  const [fieldErrors, setFieldErrors] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setResult(null);
    const parsed = profileSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      dispatch(userUpdated(await updateProfile(parsed.data)));
      setResult({ tone: 'success', text: 'Profile saved.' });
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') setFieldErrors(toFieldErrors(error.details));
      else setResult({ tone: 'error', text: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="First name"
          name="firstName"
          autoComplete="given-name"
          value={values.firstName}
          onChange={onChange}
          error={fieldErrors.firstName}
        />
        <TextField
          label="Last name"
          name="lastName"
          autoComplete="family-name"
          value={values.lastName}
          onChange={onChange}
          error={fieldErrors.lastName}
        />
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="font-medium text-ink-900">Email</dt>
          <dd className="mt-1 text-ink-700 [overflow-wrap:anywhere]">{user.email}</dd>
        </div>
        <div>
          <dt className="font-medium text-ink-900">Role</dt>
          <dd className="mt-1 text-ink-700">{ROLE_LABELS[user.role]}</dd>
        </div>
      </dl>
      <p className="text-sm text-ink-500">Only an administrator can change your email or role.</p>
      <Button icon={Save} type="submit" disabled={submitting}>
        {submitting ? 'Saving…' : 'Save profile'}
      </Button>
    </form>
  );
}

export default function ProfilePage() {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Your profile" />
      <Card as="section" aria-labelledby="profile-details-heading">
        <h2 id="profile-details-heading" className="mb-4 text-xl font-bold text-ink-900">
          Details
        </h2>
        <ProfileForm user={user} />
      </Card>
      <Card as="section" aria-labelledby="profile-appearance-heading">
        <h2 id="profile-appearance-heading" className="mb-4 text-xl font-bold text-ink-900">
          Appearance
        </h2>
        <AppearanceField labelledBy="profile-appearance-heading" />
      </Card>
      <Card as="section" aria-labelledby="profile-password-heading">
        <h2 id="profile-password-heading" className="mb-4 text-xl font-bold text-ink-900">
          Password
        </h2>
        <ChangePasswordForm />
      </Card>
      {/* Wider screens have these in the side navigation. */}
      <InstallButton
        className={buttonClass({ variant: 'secondary', className: 'w-full md:hidden' })}
      />
      <Button
        icon={LogOut}
        variant="secondary"
        className="w-full md:hidden"
        onClick={() => dispatch(signOut())}
      >
        Sign out
      </Button>
    </div>
  );
}
