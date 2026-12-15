// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { components } from '@dacn/contracts';
import { resolveAnalysisStudent } from './analysis-student-reference';

type Roster = components['schemas']['ClassStudentsResponseDto'];
const roster: Roster = {
  class: { id: 'class-1', name: 'Lớp học' },
  items: ['student-a', 'student-b'].map((id) => ({
    student: { id, fullName: 'Nguyễn An' },
    averageScore: null, completionRate: null, overdueTaskCount: 0, needsAttention: false,
  })),
};

describe('AI analysis student reference resolution (no UI rendering)', () => {
  it('does not link without an authorized roster, for an unknown member or another class', () => {
    expect(resolveAnalysisStudent('class-1', 'student-a', undefined)).toBeUndefined();
    expect(resolveAnalysisStudent('class-1', 'outsider', roster)).toBeUndefined();
    expect(resolveAnalysisStudent('other-class', 'student-a', roster)).toBeUndefined();
  });

  it('resolves full-roster members even when not flagged, distinguishing duplicate names by ID', () => {
    expect(resolveAnalysisStudent('class-1', 'student-a', roster)).toEqual({ fullName: 'Nguyễn An', href: '/giao-vien/lop-hoc/class-1/sinh-vien/student-a' });
    expect(resolveAnalysisStudent('class-1', 'student-b', roster)).toEqual({ fullName: 'Nguyễn An', href: '/giao-vien/lop-hoc/class-1/sinh-vien/student-b' });
  });

  it('encodes opaque class and student IDs without interpreting their format', () => {
    const special: Roster = { class: { id: 'class/#?', name: 'Lớp học' }, items: [{ ...roster.items[0], student: { id: 'student/#?', fullName: 'An' } }] };
    expect(resolveAnalysisStudent('class/#?', 'student/#?', special)?.href).toBe('/giao-vien/lop-hoc/class%2F%23%3F/sinh-vien/student%2F%23%3F');
  });
});
