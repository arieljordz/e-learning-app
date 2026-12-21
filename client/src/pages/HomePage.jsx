import { useSelector } from 'react-redux';
import { Link, Navigate } from 'react-router';
import Card from '../components/ui/Card.jsx';
import FullPageSpinner from '../components/ui/FullPageSpinner.jsx';
import { selectAuthStatus, selectCurrentUser } from '../features/auth/authSlice.js';
import { homePathFor } from '../features/auth/roles.js';

const AREAS = [
  { title: 'Teachers', text: 'Create lessons, stories, and timed quizzes.' },
  { title: 'Students', text: 'Read lessons, take quizzes, and track results.' },
  { title: 'Admins', text: 'Manage accounts, subjects, and platform activity.' },
];

/** Public landing page; signed-in users go straight to their dashboard. */
export default function HomePage() {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);

  if (status === 'idle' || status === 'loading') return <FullPageSpinner />;
  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  return (
    <section aria-labelledby="home-heading">
      <h1
        id="home-heading"
        className="max-w-2xl text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl"
      >
        Learn, practice, and measure progress.
      </h1>
      <p className="mt-3 max-w-2xl text-ink-700">
        Teachers publish lessons and timed quizzes. Students read, answer, and get their results
        scored automatically.
      </p>
      <Link
        to="/login"
        className="mt-6 inline-flex h-11 items-center rounded-lg bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700"
      >
        Sign in
      </Link>

      <ul className="mt-12 grid gap-4 sm:grid-cols-3">
        {AREAS.map((area) => (
          <li key={area.title}>
            <Card className="h-full">
              <h2 className="font-semibold text-ink-900">{area.title}</h2>
              <p className="mt-1 text-sm text-ink-500">{area.text}</p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
