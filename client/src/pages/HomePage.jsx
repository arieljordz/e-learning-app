import { Link } from 'react-router';
import Card from '../components/ui/Card.jsx';
import SystemStatus from '../features/system/SystemStatus.jsx';

const AREAS = [
  { role: 'admin', title: 'Admin', text: 'Manage accounts, subjects, and platform activity.' },
  { role: 'teacher', title: 'Teacher', text: 'Create lessons, stories, and timed quizzes.' },
  { role: 'student', title: 'Student', text: 'Read lessons, take quizzes, and track results.' },
];

export default function HomePage() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="home-heading">
        <h1
          id="home-heading"
          className="text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl"
        >
          Learn, practice, and measure progress.
        </h1>
        <p className="mt-3 max-w-2xl text-ink-700">
          Teachers publish lessons and timed quizzes. Students read, answer, and get their results
          scored automatically.
        </p>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-wide text-ink-500">
          Workspaces (preview)
        </h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-3">
          {AREAS.map((area) => (
            <li key={area.role}>
              <Card className="h-full">
                <h3 className="font-semibold text-ink-900">
                  <Link to={`/${area.role}`} className="hover:text-brand-700">
                    {area.title}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-ink-500">{area.text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <SystemStatus />
    </div>
  );
}
