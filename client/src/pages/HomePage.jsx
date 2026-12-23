import { LogIn } from 'lucide-react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router';
import ButtonLink from '../components/ui/ButtonLink.jsx';
import FullPageSpinner from '../components/ui/FullPageSpinner.jsx';
import { selectAuthStatus, selectCurrentUser } from '../features/auth/authSlice.js';
import { homePathFor } from '../features/auth/roles.js';
import SubjectCover from '../features/subjects/SubjectCover.jsx';

const COVERS = ['Science', 'English', 'History', 'Mathematics'];

const AREAS = [
  {
    title: 'Students',
    text: 'Read lessons and stories, take timed quizzes, and see your results. Answers are saved as you choose them.',
  },
  {
    title: 'Teachers',
    text: 'Write lessons, build quizzes, and see how each student did. Quizzes are scored for you.',
  },
  { title: 'Admins', text: 'Create accounts, manage subjects, and follow platform activity.' },
];

/** Public landing page; signed-in users go straight to their dashboard. */
export default function HomePage() {
  const status = useSelector(selectAuthStatus);
  const user = useSelector(selectCurrentUser);

  if (status === 'idle' || status === 'loading') return <FullPageSpinner />;
  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  return (
    <div className="space-y-14 lg:space-y-20">
      <section
        aria-labelledby="home-heading"
        className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-8"
      >
        <div>
          <h1
            id="home-heading"
            className="text-4xl font-extrabold leading-[1.1] tracking-tight text-ink-900 sm:text-5xl lg:text-6xl"
          >
            Read the lesson, take the quiz, see your score.
          </h1>
          <p className="mt-4 max-w-lg text-lg text-ink-700">
            LearnHub is where teachers share lessons and timed quizzes with their students, on a
            phone, tablet, or computer.
          </p>
          <ButtonLink icon={LogIn} to="/login" className="mt-7 max-sm:w-full sm:px-8">
            Sign in
          </ButtonLink>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:gap-4 lg:grid-cols-2">
          {COVERS.map((subject) => (
            <SubjectCover key={subject} subject={subject} className="h-28 w-full sm:h-44" />
          ))}
        </div>
      </section>

      <ul className="grid gap-8 border-t border-ink-200 pt-10 md:grid-cols-3">
        {AREAS.map((area) => (
          <li key={area.title}>
            <h2 className="text-xl font-bold text-ink-900">{area.title}</h2>
            <p className="mt-1 text-ink-700">{area.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
