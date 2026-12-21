// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { components } from '@dacn/contracts';
import { parseStudentListControls, selectStudents, updateStudentListParams } from './student-list-controls';

type Student = components['schemas']['ClassStudentItemDto'];

function student(id: string, fullName: string, values: Partial<Omit<Student, 'student'>> = {}): Student {
  return { student: { id, fullName }, averageScore: null, completionRate: null, overdueTaskCount: 0, needsAttention: false, ...values };
}

const defaults = { query: '', attentionOnly: false, overdueOnly: false, sort: 'default' } as const;

describe('Teacher roster display selection (no UI rendering)', () => {
  it.each(['dang thi anh', ' ĐẶNG   THỊ ', 'đặng thị anh'])('matches Vietnamese accents, Đ, case and whitespace: %s', (query) => {
    const rows = [student('a', 'Đặng Thị Anh'), student('b', 'Nguyễn Văn Bình')];
    expect(selectStudents(rows, { ...defaults, query }).map(({ student }) => student.id)).toEqual(['a']);
  });

  it('combines name and both filters with AND using the server flag', () => {
    const rows = [
      student('a', 'An', { needsAttention: true, overdueTaskCount: 2 }),
      student('b', 'An', { needsAttention: true }),
      student('c', 'An', { overdueTaskCount: 1 }),
      student('d', 'Bình', { needsAttention: true, overdueTaskCount: 2 }),
    ];
    expect(selectStudents(rows, { ...defaults, query: 'an', attentionOnly: true, overdueOnly: true }).map(({ student }) => student.id)).toEqual(['a']);
    expect(selectStudents(rows, { ...defaults, overdueOnly: true }).map(({ student }) => student.id)).toEqual(['a', 'c', 'd']);
  });

  it('does not recalculate attention from rounded metrics or missing values', () => {
    const rows = [
      student('a', 'An', { averageScore: 60, completionRate: 50, needsAttention: true }),
      student('b', 'Bình'),
      student('c', 'Chi', { averageScore: 0, needsAttention: false }),
    ];
    expect(selectStudents(rows, { ...defaults, attentionOnly: true }).map(({ student }) => student.id)).toEqual(['a']);
  });

  it.each([
    ['score-asc', ['zero', 'low', 'high', 'missing']],
    ['score-desc', ['high', 'low', 'zero', 'missing']],
    ['completion-asc', ['high', 'zero', 'low', 'missing']],
    ['completion-desc', ['low', 'zero', 'high', 'missing']],
  ] as const)('sorts %s numerically and keeps null last', (sort, expected) => {
    const rows = [
      student('missing', 'An'),
      student('low', 'Bình', { averageScore: 20, completionRate: 100 }),
      student('zero', 'Chi', { averageScore: 0, completionRate: 50 }),
      student('high', 'Dung', { averageScore: 80, completionRate: 0 }),
    ];
    expect(selectStudents(rows, { ...defaults, sort }).map(({ student }) => student.id)).toEqual(expected);
  });

  it('breaks metric ties by Vietnamese name then opaque ID, without mutating API order', () => {
    const rows = Object.freeze([
      student('z', 'Bình', { averageScore: 50 }),
      student('b', 'An', { averageScore: 50 }),
      student('a', 'An', { averageScore: 50 }),
    ]);
    expect(selectStudents(rows, { ...defaults, sort: 'score-desc' }).map(({ student }) => student.id)).toEqual(['a', 'b', 'z']);
    const original = selectStudents(rows, defaults);
    expect(original).not.toBe(rows);
    expect(original.map(({ student }) => student.id)).toEqual(['z', 'b', 'a']);
  });

  it('returns no matches without changing the source list', () => {
    const rows = [student('a', 'An')];
    expect(selectStudents(rows, { ...defaults, query: 'không tồn tại' })).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it('parses defaults, unknown sorts and strict boolean flags safely', () => {
    expect(parseStudentListControls(new URLSearchParams())).toEqual(defaults);
    expect(parseStudentListControls(new URLSearchParams('q=An&attention=true&overdue=0&sort=bad'))).toEqual({ ...defaults, query: 'An' });
    expect(parseStudentListControls(new URLSearchParams('attention=1&overdue=1&sort=completion-desc'))).toEqual({ ...defaults, attentionOnly: true, overdueOnly: true, sort: 'completion-desc' });
  });

  it('round-trips selections and clears only owned parameters without mutating the URL input', () => {
    const params = new URLSearchParams('tab=course&q=old&sort=bad');
    const controls = { query: 'Đặng Anh', attentionOnly: true, overdueOnly: true, sort: 'score-asc' } as const;
    const updated = updateStudentListParams(params, controls);
    expect(parseStudentListControls(updated)).toEqual(controls);
    expect(updated.get('tab')).toBe('course');
    expect(params.get('q')).toBe('old');
    expect(updateStudentListParams(updated, defaults).toString()).toBe('tab=course');
  });

  it('composes rapid partial edits from the latest URL before a view rerenders', () => {
    let location = new URLSearchParams('tab=course');
    location = updateStudentListParams(location, { query: 'Đ' });
    location = updateStudentListParams(location, { query: 'Đặng' });
    location = updateStudentListParams(location, { attentionOnly: true });
    location = updateStudentListParams(location, { overdueOnly: true });
    expect(parseStudentListControls(location)).toEqual({ ...defaults, query: 'Đặng', attentionOnly: true, overdueOnly: true });
    expect(location.get('tab')).toBe('course');
  });
});
