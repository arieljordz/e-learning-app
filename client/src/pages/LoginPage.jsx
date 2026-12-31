import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useLocation, useNavigate } from 'react-router';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import TextField from '../components/ui/TextField.jsx';
import {
  noticeDismissed,
  selectAuthNotice,
  selectCurrentUser,
  signIn,
} from '../features/auth/authSlice.js';
import DemoAccounts from '../features/auth/DemoAccounts.jsx';
import { homePathFor } from '../features/auth/roles.js';
import { loginSchema } from '../features/auth/schemas.js';
import ThemeToggle from '../features/appearance/ThemeToggle.jsx';
import InstallButton from '../features/install/InstallButton.jsx';
import SubjectCover from '../features/subjects/SubjectCover.jsx';
import { useFocusFirstError } from '../hooks/useFocusFirstError.js';
import Brand from '../layouts/Brand.jsx';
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

/** Books on a shelf. Different heights, all standing on the bottom edge. */
const SHELF = [
  { subject: 'Science', height: 'h-44 xl:h-52' },
  { subject: 'English', height: 'h-52 xl:h-64' },
  { subject: 'History', height: 'h-40 xl:h-48' },
  { subject: 'Mathematics', height: 'h-48 xl:h-60' },
];

/** What LearnHub is, beside the form on laptops. */
function BrandPanel() {
  return (
    <div className="hidden flex-col justify-between overflow-hidden bg-fill-strong px-12 pt-10 text-white lg:flex xl:px-16">
      <div className="[&_a]:outline-white">
        <Brand />
      </div>
      <div className="py-10">
        <p className="max-w-md text-balance text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl xl:leading-tight">
          Your lessons and quizzes, in one place.
        </p>
        <p className="mt-4 max-w-md text-balance text-lg">
          Read at your own pace, take quizzes, and see how you did.
        </p>
      </div>
      <div aria-hidden="true" className="flex items-end gap-3 xl:gap-4">
        {SHELF.map(({ subject, height }) => (
          <SubjectCover
            key={subject}
            subject={subject}
            className={`min-w-0 flex-1 rounded-b-none! ${height}`}
          />
        ))}
      </div>
    </div>
  );
}

/** Sign-in fills the whole screen, without the site header. */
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
  const [formRef, focusFirstError] = useFocusFirstError();

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  const onChange = (event) =>
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));

  /** Shared by the form and the test accounts. Resolves to whether it succeeded. */
  async function signInWith(credentials) {
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);
    const result = await dispatch(signIn(credentials));

    if (signIn.fulfilled.match(result)) {
      navigate(safeRedirect(location.state?.from, result.payload.role), { replace: true });
      // Still submitting: the button stays busy until the next page shows.
      return true;
    }
    setSubmitting(false);
    setFormError(result.payload?.message ?? 'Sign-in failed. Please try again.');
    setValues((current) => ({ ...current, password: '' }));
    return false;
  }

  async function onSubmit(event) {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(toFieldErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    await signInWith(parsed.data);
  }

  async function onDemoSignIn(credentials) {
    const signedIn = await signInWith(credentials);
    // The error shows at the top of the form, which can be off screen on phones.
    if (!signedIn) formRef.current?.scrollIntoView();
    return signedIn;
  }

  const activeNotice = notice && NOTICES[notice];

  return (
    <div className="relative grid min-h-dvh bg-surface lg:grid-cols-2">
      <BrandPanel />
      <div className="absolute right-3 top-4 flex items-center gap-1 sm:right-5">
        <InstallButton />
        <ThemeToggle />
      </div>
      <main className="flex flex-col px-5 pb-8 pt-4 sm:px-8 lg:justify-center lg:py-10">
        <div className="mx-auto w-full max-w-sm lg:hidden">
          <Brand />
        </div>
        <div className="mx-auto w-full max-w-sm pt-8 sm:pt-[12vh] lg:pt-0">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 lg:text-4xl">
            Sign in
          </h1>
          <p className="mt-1 text-ink-500">Use the email and password for your account.</p>

          <form
            ref={formRef}
            noValidate
            onSubmit={onSubmit}
            className="mt-7 space-y-5"
            aria-busy={submitting}
          >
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
              placeholder="name@example.com"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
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
            <Button icon={LogIn} type="submit" className="w-full" loading={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-7 border-t border-ink-200 pt-5 text-pretty text-ink-500">
            Forgot your password or need an account? Your administrator can help with both.
          </p>
          <DemoAccounts disabled={submitting} onSignIn={onDemoSignIn} />
        </div>
      </main>
    </div>
  );
}
