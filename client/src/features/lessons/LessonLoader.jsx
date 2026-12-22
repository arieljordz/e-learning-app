import ResourceLoader from '../../components/ResourceLoader.jsx';
import { getLesson } from '../../services/lessonsService.js';

export default function LessonLoader(props) {
  return <ResourceLoader fetcher={getLesson} noun="lesson" {...props} />;
}
