import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useLocation, useNavigate } from 'react-router';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import TextField from '../components/ui/TextField.jsx';
import {
  noticeDismissed,
  selectAuthNotice,
  selectCurrentUser,
  signIn,
} from '../features/auth/authSlice.js';
import { homePathFor } from '../features/auth/roles.js';
import { loginSchema } from '../features/auth/schemas.js';
import { toFieldErrors } from '../utils/forms.js';

const NOTICES = {
  expired: { tone: 'warning', text: 'Your session expired. Please sign in again.' },
  inactive: { tone: 'error', text: 'Your account is inactive. Contact an administrator.' },
  signed_out: { tone: 'success', text: 'You have been signed out.' },
};

/** Only follow same-app paths after sign-in (no open redirects). */
function safeRedirect(from, role) {
  const path = from?.pathname;
  if (typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')) {
    return `${path}${from.search ?? ''}`;
  }
  return homePathFor(role);
}

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector(selectCurrentUser);
  const notice = useSelector(selectAuthNotice);

  const [values, setValues] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    const result = await dispatch(signIn(parsed.data));
    setSubmitting(false);

    if (signIn.fulfilled.match(result)) {
      navigate(safeRedirect(location.state?.from, result.payload.role), { replace: true });
    } else {
      setFormError(result.payload?.message ?? 'Sign-in failed. Please try again.');
      setValues((current) => ({ ...current, password: '' }));
    }
  }

  const activeNotice = notice && NOTICES[notice];

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">Sign in</h1>
      <p className="mt-1 text-sm text-ink-500">
        Accounts are created by your administrator. There is no public sign-up.
      </p>

      <Card className="mt-6">
        <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={submitting}>
          {activeNotice && !formError && (
            <Alert tone={activeNotice.tone} onDismiss={() => dispatch(noticeDismissed())}>
              {activeNotice.text}
            </Alert>
          )}
          {formError && <Alert tone="error">{formError}</Alert>}

          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            value={values.email}
            onChange={onChange}
            error={fieldErrors.email}
            required
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={onChange}
            error={fieldErrors.password}
            required
          />
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
