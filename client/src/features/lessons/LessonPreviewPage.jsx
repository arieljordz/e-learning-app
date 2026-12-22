import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';
import Card from '../../components/ui/Card.jsx';
import PublishBar from '../../components/PublishBar.jsx';
import { changeLessonStatus } from '../../services/lessonsService.js';
import { selectCurrentUser } from '../auth/authSlice.js';
import LessonQuizzes from '../quizzes/LessonQuizzes.jsx';
import LessonArticle from './LessonArticle.jsx';
import LessonLoader from './LessonLoader.jsx';

const MESSAGES = {
  publish: 'Lesson published. Students can read it now.',
  unpublish: 'Lesson unpublished. Students can no longer see it.',
  archive: 'Lesson archived.',
  restore: 'Lesson restored as a draft.',
};

/** Teacher/admin view of one lesson: a student-style preview, publishing controls, and quizzes. */
export default function LessonPreviewPage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const basePath = `/${role}/lessons`;

  return (
    <LessonLoader key={id} id={id}>
      {(lesson, reload) => (
        <div className="space-y-6">
          <Link
            to={basePath}
            className="inline-block text-sm font-medium text-brand-700 hover:underline"
          >
            Back to lessons
          </Link>
          <PublishBar
            item={lesson}
            noun="lesson"
            hint="This is how students see the lesson."
            editPath={`${basePath}/${lesson.id}/edit`}
            messages={MESSAGES}
            changeStatus={changeLessonStatus}
            onChanged={reload}
          />
          <Card>
            <LessonArticle lesson={lesson} />
          </Card>
          <LessonQuizzes lesson={lesson} basePath={`/${role}/quizzes`} />
        </div>
      )}
    </LessonLoader>
  );
}
