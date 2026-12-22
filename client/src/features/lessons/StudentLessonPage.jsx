import { Link, useParams } from 'react-router';
import Card from '../../components/ui/Card.jsx';
import LessonArticle from './LessonArticle.jsx';
import LessonLoader from './LessonLoader.jsx';

/** Lesson reader for students. */
export default function StudentLessonPage() {
  const { id } = useParams();
  return (
    <div className="space-y-6">
      <Link to="/student/lessons" className="text-sm font-medium text-brand-700 hover:underline">
        Back to lessons
      </Link>
      <LessonLoader key={id} id={id}>
        {(lesson) => (
          <Card>
            <LessonArticle lesson={lesson} />
          </Card>
        )}
      </LessonLoader>
    </div>
  );
}
