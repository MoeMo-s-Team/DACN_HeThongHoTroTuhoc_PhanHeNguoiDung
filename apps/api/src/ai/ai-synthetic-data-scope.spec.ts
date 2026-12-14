import { AuthUser } from '../auth/auth.service';
import {
  AiSyntheticDataScopeService,
  createDacnSyntheticEntityId,
  isApprovedDacnStudyPlanId,
  isApprovedDacnStudyTaskId,
} from './ai-synthetic-data-scope';

const student: AuthUser = {
  id: '10000000-0000-4000-8000-000000000001',
  fullName: 'Student One',
  email: 'student.one@example.test',
  role: 'STUDENT',
  status: 'ACTIVE',
};
const assessmentRows = [{
  id: '50000000-0000-4000-8000-000000000001',
  topicId: '20000000-0000-4000-8000-000000000005',
}];
const topicId = '20000000-0000-4000-8000-000000000005';
const seededGoal = 'Build core computing knowledge';

function makeScope(rows = assessmentRows, attempts: unknown[] = []) {
  return new AiSyntheticDataScopeService({
    assessmentResult: { findMany: jest.fn().mockResolvedValue(rows) },
    quizAttempt: { findMany: jest.fn().mockResolvedValue(attempts) },
  } as never);
}

describe('AiSyntheticDataScopeService', () => {
  it('allows Learning Analysis with null goal and seed-backed assessments', async () => {
    await expect(makeScope().isAllowed(student, 'STUDENT_LEARNING_ANALYSIS', {
      goal: null,
      assessments: [{ topicId, topicName: 'Cấu trúc dữ liệu', score: 85, classification: 'GOOD' }],
    })).resolves.toBe(true);
  });

  it('allows Generation only with fixture goal, minutes, deadline and seed topic IDs', async () => {
    await expect(makeScope().isAllowed(student, 'STUDENT_STUDY_PLAN_GENERATION', {
      goal: seededGoal,
      availableMinutesPerWeek: 300,
      targetDeadline: '2026-12-31T23:59:59.000Z',
      assessments: [{ topicId, topicName: 'Cấu trúc dữ liệu', score: 85, classification: 'GOOD' }],
      topics: [{ topicId, topicName: 'Cấu trúc dữ liệu' }],
    })).resolves.toBe(true);
  });

  it('accepts quiz-only mastery from a stored Student-owned Attempt on seeded Lesson/Topic data', async () => {
    await expect(makeScope([], [{ quiz: { lesson: { id: '21000000-0000-4000-8000-000000000001', topicId } } }])
      .isAllowed(student, 'STUDENT_LEARNING_ANALYSIS', {
        goal: null,
        assessments: [{ topicId, topicName: 'Cấu trúc dữ liệu', score: 85, classification: 'GOOD' }],
      })).resolves.toBe(true);
  });

  it.each([
    ['non-seed Student', { ...student, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }],
    ['wrong seed email', { ...student, email: 'student.one@real.example' }],
    ['non-Student role', { ...student, role: 'TEACHER' as const }],
  ])('rejects %s identity', async (_label, user) => {
    await expect(makeScope().isAllowed(user, 'STUDENT_LEARNING_ANALYSIS', { goal: null, assessments: [{ topicId }] }))
      .resolves.toBe(false);
  });

  it('rejects any non-seed assessment row even if the visible input contains only seed topics', async () => {
    await expect(makeScope([{ ...assessmentRows[0], id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }])
      .isAllowed(student, 'STUDENT_LEARNING_ANALYSIS', { goal: null, assessments: [{ topicId }] }))
      .resolves.toBe(false);
  });

  it.each([
    ['unapproved goal', { goal: 'A real personal goal', availableMinutesPerWeek: 300, targetDeadline: '2026-12-31T23:59:59.000Z', assessments: [{ topicId }], topics: [{ topicId }] }],
    ['unapproved weekly availability', { goal: seededGoal, availableMinutesPerWeek: 275, targetDeadline: '2026-12-31T23:59:59.000Z', assessments: [{ topicId }], topics: [{ topicId }] }],
    ['unapproved deadline', { goal: seededGoal, availableMinutesPerWeek: 300, targetDeadline: '2027-01-02T00:00:00.000Z', assessments: [{ topicId }], topics: [{ topicId }] }],
    ['unseeded topic', { goal: seededGoal, availableMinutesPerWeek: 300, targetDeadline: '2026-12-31T23:59:59.000Z', assessments: [{ topicId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }], topics: [{ topicId }] }],
  ])('rejects Generation with %s', async (_label, input) => {
    await expect(makeScope().isAllowed(student, 'STUDENT_STUDY_PLAN_GENERATION', input)).resolves.toBe(false);
  });

  it('rejects adjustment payload containing the unverified non-seed task ID', async () => {
    await expect(makeScope().isAllowed(student, 'STUDENT_STUDY_PLAN_ADJUSTMENT', {
      goal: seededGoal,
      todoTasks: [{ taskId: '90000000-0000-4000-8000-000000000001', topicId, title: 'unverified text' }],
      topicMastery: [],
    })).resolves.toBe(false);
  });

  it('recognizes only seed and approved generated UUID namespaces', () => {
    expect(isApprovedDacnStudyPlanId('40000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isApprovedDacnStudyPlanId('41000000-b762-4a57-9cdf-931abf66e370')).toBe(true);
    expect(isApprovedDacnStudyPlanId('90000000-0000-4000-8000-000000000001')).toBe(false);
    expect(isApprovedDacnStudyTaskId('60000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isApprovedDacnStudyTaskId('61000000-b762-4a57-9cdf-931abf66e370')).toBe(true);
    expect(isApprovedDacnStudyTaskId('90000000-0000-4000-8000-000000000001')).toBe(false);
  });

  it('creates collision-resistant valid UUIDs in separate generated namespaces', () => {
    const planIds = Array.from({ length: 100 }, () => createDacnSyntheticEntityId('plan'));
    const taskIds = Array.from({ length: 100 }, () => createDacnSyntheticEntityId('task'));
    expect(new Set([...planIds, ...taskIds]).size).toBe(200);
    expect(planIds.every((id) => /^41000000-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true);
    expect(taskIds.every((id) => /^61000000-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true);
  });
});
