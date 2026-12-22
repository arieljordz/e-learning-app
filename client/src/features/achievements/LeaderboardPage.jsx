import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import Alert from '../../components/ui/Alert.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { getLeaderboard } from '../../services/achievementsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import { classTitle } from '../classes/format.js';
import LeaderboardChoice from './LeaderboardChoice.jsx';

function Ranking({ entries }) {
  return (
    <Card className="px-0 py-0 sm:px-0 sm:py-0">
      <table className="w-full text-left">
        <caption className="sr-only">Leaderboard</caption>
        <thead className="border-b border-ink-200 text-sm text-ink-500">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Place
            </th>
            <th scope="col" className="px-2 py-3 font-semibold">
              Student
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Points
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-200">
          {entries.map(({ rank, name, points, isMe }, index) => (
            // Names can repeat and the API sends no ids; the list never reorders in place.
            <tr key={index} className={isMe ? 'bg-brand-50' : ''}>
              <td className="w-16 px-4 py-3 font-bold tabular-nums text-ink-900">{rank}</td>
              <th
                scope="row"
                className="px-2 py-3 font-normal text-ink-900 [overflow-wrap:anywhere]"
              >
                {name}
                {isMe && ' '}
                {isMe && <span className="font-semibold">(you)</span>}
              </th>
              <td className="px-4 py-3 text-right font-bold tabular-nums text-ink-900">{points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Leaderboard({ board, role, reload }) {
  const isStudent = role === 'student';
  const { entries, isShown, hasLeaderboard, ownPoints, shownCount } = board;
  return (
    <div className="space-y-6">
      <div>
        {isStudent ? (
          <BackLink to="/student/achievements">My achievements</BackLink>
        ) : (
          <BackLink to={`/${role}/classes/${board.class.id}`}>{classTitle(board.class)}</BackLink>
        )}
        <PageHeader
          title="Leaderboard"
          description={`${classTitle(board.class)}. Points from the best score on each of the teacher's quizzes.`}
        />
      </div>

      {!isStudent && (
        <Alert tone={hasLeaderboard ? 'info' : 'warning'}>
          {hasLeaderboard
            ? 'Only students who chose to be shown appear here. Students see the top 10 and themselves.'
            : 'Students can’t see this leaderboard. Edit the class to turn it on.'}
        </Alert>
      )}

      {isShown && entries.length === 0 && (
        <EmptyState title="Nobody is shown yet">
          Students appear here once they choose to be shown.
        </EmptyState>
      )}
      {entries.length > 0 && <Ranking entries={entries} />}
      {isStudent && isShown && shownCount > entries.length && (
        <p className="text-ink-500">{shownCount} students are on this leaderboard.</p>
      )}

      {isStudent && (
        <Card>
          {!isShown && (
            <p className="mb-2 text-ink-900">
              You have <span className="font-bold">{ownPoints}</span> points here. Nobody else on
              this leaderboard can see them. To join and see the others, choose to be shown.
            </p>
          )}
          <LeaderboardChoice onChanged={reload} />
        </Card>
      )}
    </div>
  );
}

/** Points of a class, for its students and staff. */
export default function LeaderboardPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  return (
    <ResourceLoader key={id} fetcher={getLeaderboard} id={id} noun="leaderboard">
      {(board, reload) => <Leaderboard board={board} role={role} reload={reload} />}
    </ResourceLoader>
  );
}
