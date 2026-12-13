import { AuthenticatedHome } from '../../../../../auth/authenticated-home';
import { StudentQuizAttemptResult } from './student-quiz-attempt-result';

export default async function StudentQuizResultPage({ params }: { params: Promise<{ lessonId: string; attemptId: string }> }) {
  const { lessonId, attemptId } = await params;
  return <AuthenticatedHome role="STUDENT"><StudentQuizAttemptResult lessonId={lessonId} attemptId={attemptId} /></AuthenticatedHome>;
}
