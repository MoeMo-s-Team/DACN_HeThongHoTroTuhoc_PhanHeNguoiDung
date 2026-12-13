import { AuthenticatedHome } from '../../auth/authenticated-home';
import { StudentLessons } from './student-lessons';

export default function StudentLessonsPage() {
  return <AuthenticatedHome role="STUDENT"><StudentLessons /></AuthenticatedHome>;
}
