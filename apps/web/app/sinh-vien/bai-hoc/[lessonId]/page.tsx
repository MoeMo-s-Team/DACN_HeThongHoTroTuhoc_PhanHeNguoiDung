import { AuthenticatedHome } from '../../../auth/authenticated-home';
import { StudentLessonDetail } from './student-lesson-detail';

export default async function StudentLessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  return <AuthenticatedHome role="STUDENT"><StudentLessonDetail lessonId={lessonId} /></AuthenticatedHome>;
}
