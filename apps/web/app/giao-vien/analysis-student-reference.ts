import type { components } from '@dacn/contracts';

type Roster = components['schemas']['ClassStudentsResponseDto'];

export function resolveAnalysisStudent(
  classId: string,
  studentId: string,
  roster: Roster | undefined,
): { fullName: string; href: string } | undefined {
  if (roster?.class.id !== classId) return undefined;
  const member = roster.items.find(({ student }) => student.id === studentId);
  if (!member) return undefined;
  return {
    fullName: member.student.fullName,
    href: `/giao-vien/lop-hoc/${encodeURIComponent(classId)}/sinh-vien/${encodeURIComponent(studentId)}`,
  };
}
