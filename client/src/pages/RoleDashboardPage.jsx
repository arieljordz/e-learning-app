import { useSelector } from 'react-redux';
import PageHeader from '../components/ui/PageHeader.jsx';
import StudentOverview from '../features/attempts/StudentOverview.jsx';
import { selectCurrentUser } from '../features/auth/authSlice.js';
import TeacherOverview from '../features/results/TeacherOverview.jsx';
import AdminOverview from '../features/users/AdminOverview.jsx';

const OVERVIEWS = { admin: AdminOverview, teacher: TeacherOverview, student: StudentOverview };

/** Role home page. */
export default function RoleDashboardPage({ role }) {
  const user = useSelector(selectCurrentUser);
  const Overview = OVERVIEWS[role];

  return (
    <div className="space-y-8">
      <PageHeader title={user ? `Hi, ${user.firstName}` : 'Home'} />
      <Overview />
    </div>
  );
}
