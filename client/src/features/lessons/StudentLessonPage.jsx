import { useParams } from 'react-router';
import BackLink from '../../components/ui/BackLink.jsx';
import StudentLessonQuizzes from '../quizzes/StudentLessonQuizzes.jsx';
import LessonArticle from './LessonArticle.jsx';
import LessonLoader from './LessonLoader.jsx';

/** Lesson reader for students, followed by the lesson's quizzes. */
export default function StudentLessonPage() {
  const { id } = useParams();
  return (
    <div className="space-y-4">
      <BackLink to="/student/lessons">Lessons</BackLink>
      <LessonLoader key={id} id={id}>
        {(lesson) => (
          <div className="space-y-10">
            <LessonArticle lesson={lesson} />
            <StudentLessonQuizzes lessonId={lesson.id} />
          </div>
        )}
      </LessonLoader>
    </div>
  );
}
