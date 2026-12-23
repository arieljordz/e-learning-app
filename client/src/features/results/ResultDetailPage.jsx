import { useState } from 'react';
import { Award, ChartColumn } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Toast from '../../components/ui/Toast.jsx';
import { getAttemptResult } from '../../services/reportsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import AnswerReview from './AnswerReview.jsx';
import AttemptLimit from './AttemptLimit.jsx';
import EssayGrading from './EssayGrading.jsx';
import ScoreCard from './ScoreCard.jsx';

function ResultDetail({ loaded, basePath }) {
  const [graded, setGraded] = useState(null);
  const [message, setMessage] = useState(null);
  const attempt = graded ?? loaded;
  const { needsGrading } = attempt.result;
  const resultsPath = `${basePath}/results`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ScoreCard attempt={attempt} heading={attempt.student.name} details={attempt.quiz.title}>
        <ButtonLink
          icon={ChartColumn}
          variant="secondary"
          to={`${resultsPath}?quizId=${attempt.quiz.id}`}
        >
          Results for this quiz
        </ButtonLink>
        <ButtonLink
          icon={ChartColumn}
          variant="secondary"
          to={`${resultsPath}?studentId=${attempt.student.id}`}
        >
          Results for this student
        </ButtonLink>
        {attempt.hasCertificate && (
          <ButtonLink
            icon={Award}
            variant="secondary"
            to={`${basePath}/certificates/${attempt.id}`}
          >
            View certificate
          </ButtonLink>
        )}
      </ScoreCard>
      {needsGrading && (
        <EssayGrading
          attempt={attempt}
          onGraded={(next) => {
            setGraded(next);
            setMessage('Grades saved.');
            window.scrollTo?.(0, 0);
          }}
        />
      )}
      <AttemptLimit quizId={attempt.quiz.id} student={attempt.student} />
      <AnswerReview review={attempt.review} whose="Student's answer" hideUngraded={needsGrading} />
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </div>
  );
}

/** Teacher/admin view of one student's finished attempt, with every answer. */
export default function ResultDetailPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);

  return (
    <ResourceLoader key={id} fetcher={getAttemptResult} id={id} noun="result">
      {(attempt) => <ResultDetail loaded={attempt} basePath={`/${role}`} />}
    </ResourceLoader>
  );
}
