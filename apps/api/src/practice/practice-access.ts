import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.service';
import {
  assertStoredResourceId,
  assertTeacher,
  forbiddenResource,
  resourceNotFound,
} from '../teacher/teacher.service';

export const practiceInclude = {
  teacher: { select: { id: true, fullName: true } },
  student: { select: { id: true, fullName: true } },
  topic: { select: { id: true, name: true, course: { select: { id: true, name: true } } } },
  attachment: { select: { filename: true, size: true } },
  attempts: {
    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    take: 1,
    select: { score: true },
  },
} satisfies Prisma.PracticeRecommendationInclude;
export type PracticeRow = Prisma.PracticeRecommendationGetPayload<{
  include: typeof practiceInclude;
}>;

export function practiceConflict(
  message = 'Đề xuất đã thay đổi hoặc thao tác không phù hợp với trạng thái hiện tại.',
): never {
  throw new ConflictException({ code: 'PRACTICE_CONFLICT', message, details: null });
}

export async function teacherClass(
  tx: Prisma.TransactionClient,
  user: AuthUser,
  classId: string,
  lock = false,
) {
  assertTeacher(user);
  assertStoredResourceId(classId);
  const rows = lock
    ? await tx.$queryRaw<
        Array<{ id: string; teacherId: string }>
      >`SELECT id, teacher_id AS "teacherId" FROM classes WHERE id = ${classId}::uuid FOR SHARE`
    : await tx.class.findMany({ where: { id: classId }, select: { id: true, teacherId: true } });
  if (!rows[0]) throw resourceNotFound();
  if (rows[0].teacherId !== user.id) throw forbiddenResource();
}

export async function activeRecipient(
  tx: Prisma.TransactionClient,
  classId: string,
  studentId: string,
  lock = false,
) {
  assertStoredResourceId(studentId);
  const rows = lock
    ? await tx.$queryRaw<Array<{ id: string }>>`
      SELECT u.id FROM class_members m JOIN users u ON u.id = m.student_id
      WHERE m.class_id = ${classId}::uuid AND m.student_id = ${studentId}::uuid
        AND u.role = 'STUDENT' AND u.status = 'ACTIVE' FOR SHARE OF m, u`
    : await tx.user.findMany({
        where: {
          id: studentId,
          role: 'STUDENT',
          status: 'ACTIVE',
          classMemberships: { some: { classId } },
        },
        select: { id: true },
      });
  if (!rows.length) throw forbiddenResource();
}

export async function practiceRow(
  tx: Prisma.TransactionClient,
  user: AuthUser,
  id: string,
  classId?: string,
  lock = false,
): Promise<PracticeRow> {
  assertStoredResourceId(id);
  if (lock)
    await tx.$queryRaw`SELECT id FROM practice_recommendations WHERE id = ${id}::uuid FOR UPDATE`;
  const row = await tx.practiceRecommendation.findUnique({
    where: { id },
    include: practiceInclude,
  });
  if (!row) throw resourceNotFound();
  if (classId !== undefined) {
    await teacherClass(tx, user, classId, lock);
    if (row.classId !== classId || row.teacherId !== user.id) throw forbiddenResource();
  } else {
    if (user.role !== 'STUDENT' || row.studentId !== user.id || row.status !== 'PUBLISHED')
      throw forbiddenResource();
    const classes = lock
      ? await tx.$queryRaw<
          Array<{ teacherId: string }>
        >`SELECT teacher_id AS "teacherId" FROM classes WHERE id = ${row.classId}::uuid FOR SHARE`
      : await tx.class.findMany({ where: { id: row.classId }, select: { teacherId: true } });
    if (classes[0]?.teacherId !== row.teacherId) throw forbiddenResource();
    await activeRecipient(tx, row.classId, row.studentId, lock);
  }
  return row;
}
