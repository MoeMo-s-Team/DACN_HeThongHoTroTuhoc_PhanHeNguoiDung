// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { reportStudentLabel, reportStudentNames } from './report-student-labels';

describe('Saved Teacher report student identities (no UI rendering)', () => {
  it('resolves saved names from attention and progress entries by exact student ID', () => {
    const names = reportStudentNames({
      needsAttentionStudents: [{ studentId: 'student-a', fullName: 'Nguyễn Văn An' }],
      progressWarnings: [{ studentId: 'student-b', fullName: 'Lê Thị Bình' }],
    });
    expect(reportStudentLabel('student-a', names)).toBe('Nguyễn Văn An (ID: student-a)');
    expect(reportStudentLabel('student-b', names)).toBe('Lê Thị Bình (ID: student-b)');
    expect(reportStudentLabel('student', names)).toBe('Tên chưa được lưu (ID: student)');
  });

  it('keeps identical names attached to their distinct opaque IDs', () => {
    const names = reportStudentNames({ needsAttentionStudents: [
      { studentId: 'one', fullName: 'Nguyễn An' }, { studentId: 'two', fullName: 'Nguyễn An' },
    ] });
    expect(reportStudentLabel('one', names)).toBe('Nguyễn An (ID: one)');
    expect(reportStudentLabel('two', names)).toBe('Nguyễn An (ID: two)');
  });

  it('does not leak names between reports or replace a historical name', () => {
    const oldReport = reportStudentNames({ needsAttentionStudents: [{ studentId: 'a', fullName: 'Tên tại thời điểm phân tích' }] });
    const newReport = reportStudentNames({ progressWarnings: [{ studentId: 'a', fullName: 'Tên mới' }] });
    expect(reportStudentLabel('a', oldReport)).toBe('Tên tại thời điểm phân tích (ID: a)');
    expect(reportStudentLabel('a', newReport)).toBe('Tên mới (ID: a)');
    expect(reportStudentLabel('a', reportStudentNames({}))).toBe('Tên chưa được lưu (ID: a)');
  });

  it.each([undefined, null, [], { needsAttentionStudents: 'legacy' }, {
    needsAttentionStudents: [null, 'text', { studentId: 'a' }, { studentId: 'a', fullName: '  ' }, { studentId: 3, fullName: 'Wrong ID' }],
    progressWarnings: [false, { studentId: 'b', fullName: null }],
  }])('handles legacy and malformed snapshots without guessing names: %j', (snapshot) => {
    const names = reportStudentNames(snapshot);
    expect(names.size).toBe(0);
    expect(reportStudentLabel('a', names)).toBe('Tên chưa được lưu (ID: a)');
    expect(reportStudentLabel(undefined, names)).toBe('N/A');
    expect(reportStudentLabel(' ', names)).toBe('N/A');
  });
});
