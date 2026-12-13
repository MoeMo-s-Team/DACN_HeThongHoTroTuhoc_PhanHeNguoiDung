import { AuthenticatedHome } from '../../../../auth/authenticated-home';
import { StudentLessonQuiz } from './student-lesson-quiz';

export default async function StudentLessonQuizPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  return <AuthenticatedHome role="STUDENT"><StudentLessonQuiz lessonId={lessonId} /></AuthenticatedHome>;
}
