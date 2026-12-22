import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import DataList from '../../components/DataList.jsx';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import TitleLink from '../../components/TitleLink.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { getClassAnalytics } from '../../services/analyticsService.js';
import { formatDateTime } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { classTitle } from '../classes/format.js';
import { formatAverage } from './format.js';

const ATTENTION = {
  not_started: { tone: 'warning', label: 'No quiz yet' },
  low_scores: { tone: 'danger', label: 'Low scores' },
};

function Attention({ reason }) {
  if (!reason) return <span className="text-ink-500">None</span>;
  const { tone, label } = ATTENTION[reason] ?? { tone: 'neutral', label: 'Check' };
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

function ClassAnalytics({ data, role }) {
  const { students, quizzes, quizCount, averagePercentage } = data;
  const attentionCount = students.filter(({ attention }) => attention).length;
  // Those who need attention first; by name otherwise.
  const ordered = [
    ...students.filter(({ attention }) => attention),
    ...students.filter(({ attention }) => !attention),
  ];
  return (
    <div className="space-y-6">
      <div>
        <BackLink to={`/${role}/classes/${data.class.id}`}>{classTitle(data.class)}</BackLink>
        <PageHeader
          title="Class progress"
          description={
            averagePercentage === null
              ? 'Best scores on the published quizzes this class can open.'
              : `Average ${averagePercentage}%, from best scores on the published quizzes this class can open.`
          }
        />
      </div>

      <section aria-labelledby="students-heading" className="space-y-3">
        <div>
          <h2 id="students-heading" className="text-xl font-bold text-ink-900">
            Students
          </h2>
          {attentionCount > 0 && (
            <p className="text-ink-700">
              {attentionCount} may need help: no scored quiz yet, or fewer than half passed.
            </p>
          )}
        </div>
        {students.length === 0 ? (
          <EmptyState title="No students yet">Add students to the class first.</EmptyState>
        ) : (
          <DataList
            label="Students"
            rows={ordered}
            titleHeader="Student"
            title={({ id, name }) => (
              <TitleLink to={`/${role}/results?studentId=${id}`}>{name}</TitleLink>
            )}
            columns={[
              {
                header: 'Quizzes taken',
                cell: ({ takenCount }) => `${takenCount} of ${quizCount}`,
              },
              { header: 'Passed', cell: ({ passedCount }) => passedCount },
              {
                header: 'Average',
                cell: (student) => formatAverage(student.averagePercentage),
              },
              {
                header: 'Last quiz started',
                cell: ({ lastActivityAt }) => formatDateTime(lastActivityAt),
                wideOnly: true,
              },
            ]}
            badgeHeader="Attention"
            badge={({ attention }) => <Attention reason={attention} />}
          />
        )}
      </section>

      <section aria-labelledby="quizzes-heading" className="space-y-3">
        <h2 id="quizzes-heading" className="text-xl font-bold text-ink-900">
          Quizzes
        </h2>
        {quizzes.length === 0 ? (
          <EmptyState title="No published quizzes">
            Quizzes appear here when they and their lessons are published for this class.
          </EmptyState>
        ) : (
          <DataList
            label="Quizzes"
            rows={quizzes}
            titleHeader="Quiz"
            title={({ id, title }) => (
              <TitleLink to={`/${role}/quizzes/${id}/analytics?classId=${data.class.id}`}>
                {title}
              </TitleLink>
            )}
            columns={[
              {
                header: 'Taken by',
                cell: ({ takenCount }) => `${takenCount} of ${students.length}`,
              },
              { header: 'Passed', cell: ({ passedCount }) => passedCount },
              { header: 'Average', cell: (quiz) => formatAverage(quiz.averagePercentage) },
            ]}
          />
        )}
      </section>
    </div>
  );
}

/** How a class is doing, for its teacher or an admin. */
export default function ClassAnalyticsPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  return (
    <ResourceLoader key={id} fetcher={getClassAnalytics} id={id} noun="class">
      {(data) => <ClassAnalytics data={data} role={role} />}
    </ResourceLoader>
  );
}
