import Link from 'next/link';
import { AuthenticatedHome } from '../../../auth/authenticated-home';
import { StudentNavigation } from '../../student-navigation';
import { StudentPracticeDetail } from './student-practice-detail';

export default async function StudentPracticePage({
  params,
}: Readonly<{ params: Promise<{ recommendationId: string }> }>) {
  const { recommendationId } = await params;
  return (
    <AuthenticatedHome role="STUDENT">
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <StudentNavigation currentPath="/sinh-vien/tong-quan" />
        <div className="min-w-0 space-y-5">
          <Link href="/sinh-vien/tong-quan" className="inline-flex min-h-11 items-center font-semibold text-teal underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">
            ← Quay lại Tổng quan
          </Link>
          <h1 className="text-2xl font-bold sm:text-3xl">Luyện tập theo đề xuất của giáo viên</h1>
          <StudentPracticeDetail key={recommendationId} id={recommendationId} />
        </div>
      </div>
    </AuthenticatedHome>
  );
}
