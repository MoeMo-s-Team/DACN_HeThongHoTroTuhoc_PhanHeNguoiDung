import type { components } from '@dacn/contracts';

type Student = components['schemas']['ClassStudentItemDto'];
const sorts = ['default', 'score-asc', 'score-desc', 'completion-asc', 'completion-desc'] as const;
export type StudentListSort = typeof sorts[number];
export type StudentListControls = {
  query: string;
  attentionOnly: boolean;
  overdueOnly: boolean;
  sort: StudentListSort;
};

export function parseStudentListControls(params: URLSearchParams): StudentListControls {
  const sort = params.get('sort');
  return {
    query: params.get('q') ?? '',
    attentionOnly: params.get('attention') === '1',
    overdueOnly: params.get('overdue') === '1',
    sort: sorts.find((value) => value === sort) ?? 'default',
  };
}

export function updateStudentListParams(params: URLSearchParams, patch: Partial<StudentListControls>): URLSearchParams {
  const controls = { ...parseStudentListControls(params), ...patch };
  const next = new URLSearchParams(params);
  for (const key of ['q', 'attention', 'overdue', 'sort']) next.delete(key);
  if (controls.query) next.set('q', controls.query);
  if (controls.attentionOnly) next.set('attention', '1');
  if (controls.overdueOnly) next.set('overdue', '1');
  if (controls.sort !== 'default') next.set('sort', controls.sort);
  return next;
}

function searchableName(value: string): string {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim().replace(/\s+/g, ' ');
}

export function selectStudents(items: readonly Student[], controls: StudentListControls): Student[] {
  const query = searchableName(controls.query);
  const selected = items.filter((item) => searchableName(item.student.fullName).includes(query)
    && (!controls.attentionOnly || item.needsAttention)
    && (!controls.overdueOnly || item.overdueTaskCount > 0));
  if (controls.sort === 'default') return selected;

  const field = controls.sort.startsWith('score-') ? 'averageScore' : 'completionRate';
  const direction = controls.sort.endsWith('-asc') ? 1 : -1;
  return selected.sort((a, b) => {
    const left = a[field];
    const right = b[field];
    // Missing metrics stay last in both directions; zero remains a valid value.
    if (left === null && right !== null) return 1;
    if (left !== null && right === null) return -1;
    if (left !== null && right !== null && left !== right) return (left - right) * direction;
    return a.student.fullName.localeCompare(b.student.fullName, 'vi') || a.student.id.localeCompare(b.student.id);
  });
}
