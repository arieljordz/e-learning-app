import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import { getAttemptResult } from '../../services/reportsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import AnswerReview from './AnswerReview.jsx';
import AttemptLimit from './AttemptLimit.jsx';
import ScoreCard from './ScoreCard.jsx';

/** Teacher/admin view of one student's finished attempt, with every answer. */
export default function ResultDetailPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const resultsPath = `/${role}/results`;

  return (
    <ResourceLoader key={id} fetcher={getAttemptResult} id={id} noun="result">
      {(attempt) => (
        <div className="mx-auto max-w-3xl space-y-6">
          <ScoreCard attempt={attempt} heading={attempt.student.name} details={attempt.quiz.title}>
            <ButtonLink variant="secondary" to={`${resultsPath}?quizId=${attempt.quiz.id}`}>
              Results for this quiz
            </ButtonLink>
            <ButtonLink variant="secondary" to={`${resultsPath}?studentId=${attempt.student.id}`}>
              Results for this student
            </ButtonLink>
          </ScoreCard>
          <AttemptLimit quizId={attempt.quiz.id} student={attempt.student} />
          <AnswerReview review={attempt.review} whose="Student's answer" />
        </div>
      )}
    </ResourceLoader>
  );
}
