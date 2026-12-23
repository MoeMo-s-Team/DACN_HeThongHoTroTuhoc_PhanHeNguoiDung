import { AuthenticatedHome } from '../../auth/authenticated-home';
import { StudentQuizHistory } from './student-quiz-history';

export default function StudentQuizHistoryPage() {
  return <AuthenticatedHome role="STUDENT"><StudentQuizHistory /></AuthenticatedHome>;
}
