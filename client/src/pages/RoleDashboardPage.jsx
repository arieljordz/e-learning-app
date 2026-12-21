import Card from '../components/ui/Card.jsx';
import { NAVIGATION } from '../layouts/navigation.js';

/** Placeholder dashboard per role until feature phases add real content. */
export default function RoleDashboardPage({ role }) {
  const { title, items } = NAVIGATION[role];
  const upcoming = items.filter((item) => !item.to);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink-900">{title} dashboard</h1>
      <p className="mt-1 text-sm text-ink-500">
        Foundation preview. Access to this area will require sign-in from Phase 2.
      </p>

      <Card className="mt-6">
        <h2 className="font-semibold text-ink-900">Coming next</h2>
        <ul className="mt-3 space-y-2 text-sm text-ink-700">
          {upcoming.map((item) => (
            <li key={item.label} className="flex justify-between gap-4">
              <span>{item.label}</span>
              <span className="text-ink-500">Phase {item.phase}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
