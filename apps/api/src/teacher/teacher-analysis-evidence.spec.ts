import { buildTeacherAnalysisInput, renderTeacherAnalysisResult, TeacherAnalysisAiInput, TeacherAnalysisCandidate, TeacherAnalysisSnapshot } from './teacher-analysis-evidence';
import { AiOutputValidator } from '../ai/ai-output.validator';

const snapshot: TeacherAnalysisSnapshot = {
  classId: 'class-1',
  studentCount: 4,
  classAverageScore: 84.6,
  topicAverageScores: [
    { topic: { id: 'topic-weak', name: 'Đại số' }, averageScore: 55, weakTopic: true },
    { topic: { id: 'topic-null', name: 'Hình học' }, averageScore: null, weakTopic: false },
  ],
  classCompletionRate: 55,
  overdueTaskCount: 2,
  needsAttentionStudents: [
    { studentId: 'student-A', reasons: ['AVERAGE_SCORE_BELOW_60'] },
    { studentId: 'student-B', reasons: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'] },
    { studentId: 'student-C', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
  ],
  progressWarnings: [
    { studentId: 'student-P', actualProgress: 40, expectedProgress: 70 },
  ],
};

const candidate = (evidence: TeacherAnalysisAiInput['evidenceCatalog']): TeacherAnalysisCandidate => ({
  taskContractVersion: 'structured-evidence-v1',
  highlights: [],
  attentionGroups: [],
  recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [evidence.find(({ kind }) => kind === 'CLASS_CONTEXT')!.evidenceId] }],
});

describe('Teacher structured evidence', () => {
  it('creates request-local facts with class, topic, and exact student scopes', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    expect(input.evidenceCatalog).toEqual(expect.arrayContaining([
      expect.objectContaining({ scope: 'class', kind: 'CLASS_AVERAGE_SCORE', value: 84.6 }),
      expect.objectContaining({ scope: 'class', kind: 'CLASS_COMPLETION', value: 55 }),
      expect.objectContaining({ scope: 'topic', kind: 'WEAK_TOPIC', topicId: 'topic-weak' }),
      expect.objectContaining({ scope: 'student', kind: 'ATTENTION_REASON', studentId: 'student-A', value: 'AVERAGE_SCORE_BELOW_60' }),
      expect.objectContaining({ scope: 'student', kind: 'PROGRESS_WARNING', studentId: 'student-P' }),
    ]));
    expect(input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')).toBeDefined();
    expect(input.evidenceCatalog.every(({ evidenceId }) => evidenceId.startsWith('F'))).toBe(true);
  });

  it('does not create evidence from null metrics', () => {
    const input = buildTeacherAnalysisInput({ ...snapshot, classAverageScore: null, classCompletionRate: null });
    expect(input.evidenceCatalog.some(({ kind }) => kind === 'CLASS_AVERAGE_SCORE' || kind === 'CLASS_COMPLETION')).toBe(false);
    expect(input.evidenceCatalog.some(({ kind, topicId }) => kind === 'WEAK_TOPIC' && topicId === 'topic-null')).toBe(false);
  });

  it('rejects class metric references used as student reasons and cross-student reason transfer', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const validator = new AiOutputValidator();
    const base = candidate(input.evidenceCatalog);
    const classAverage = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_AVERAGE_SCORE')!.evidenceId;
    const classCompletion = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_COMPLETION')!.evidenceId;
    const studentA = input.evidenceCatalog.find(({ kind, studentId }) => kind === 'ATTENTION_REASON' && studentId === 'student-A')!.evidenceId;

    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...base,
      attentionGroups: [{ reasonCodes: ['AVERAGE_SCORE_BELOW_60'], evidenceIds: [classAverage] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...base,
      attentionGroups: [{ reasonCodes: ['COMPLETION_RATE_BELOW_50'], evidenceIds: [classCompletion] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...base,
      attentionGroups: [{ reasonCodes: ['COMPLETION_RATE_BELOW_50'], evidenceIds: [studentA] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
  });

  it('accepts a multi-reason group only when every student has every selected reason', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const validator = new AiOutputValidator();
    const multiReasonRefs = input.evidenceCatalog.filter(({ kind, studentId, value }) =>
      kind === 'ATTENTION_REASON' && studentId === 'student-B'
      && ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'].includes(String(value)));
    const oneReasonRef = input.evidenceCatalog.find(({ kind, studentId, value }) =>
      kind === 'ATTENTION_REASON' && studentId === 'student-A' && value === 'AVERAGE_SCORE_BELOW_60')!;

    expect(multiReasonRefs).toHaveLength(2);
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...candidate(input.evidenceCatalog),
      attentionGroups: [{ reasonCodes: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'], evidenceIds: multiReasonRefs.map(({ evidenceId }) => evidenceId) }],
    })).toEqual({ valid: true });
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...candidate(input.evidenceCatalog),
      attentionGroups: [{ reasonCodes: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'], evidenceIds: [
        ...multiReasonRefs.map(({ evidenceId }) => evidenceId), oneReasonRef.evidenceId,
      ] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
  });

  it('renders student reason highlights with explicit scope and points, not percentages', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const studentScore = input.evidenceCatalog.find(({ kind, studentId }) => kind === 'ATTENTION_REASON' && studentId === 'student-A')!;
    const result = renderTeacherAnalysisResult(input, {
      ...candidate(input.evidenceCatalog),
      highlights: [studentScore.evidenceId],
    });

    expect(result.summary).toContain('Sinh viên được đánh dấu vì điểm trung bình dưới 60/100');
    expect(result.summary).not.toContain('60%');
  });

  it('renders class score as points and class completion as a percent', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const score = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_AVERAGE_SCORE')!;
    const rate = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_COMPLETION')!;
    const result = renderTeacherAnalysisResult(input, {
      ...candidate(input.evidenceCatalog),
      highlights: [score.evidenceId, rate.evidenceId],
    });
    expect(result.summary).toContain('Điểm trung bình lớp là 84,6/100');
    expect(result.summary).toContain('Tỷ lệ hoàn thành của lớp là 55%');
  });

  it('renders selected highlights and recommendation clauses in evidence-catalog order', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const classAverage = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_AVERAGE_SCORE')!;
    const classCompletion = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_COMPLETION')!;
    const classProgress = input.evidenceCatalog.find(({ kind }) => kind === 'OVERDUE_TASK_COUNT')!;
    const result = renderTeacherAnalysisResult(input, {
      taskContractVersion: 'structured-evidence-v1',
      highlights: [classCompletion.evidenceId, classAverage.evidenceId],
      attentionGroups: [],
      recommendations: [
        { action: 'REVIEW_CLASS_PROGRESS', evidenceIds: [classProgress.evidenceId, classCompletion.evidenceId] },
        { action: 'CHECK_CLASS_NEEDS', evidenceIds: [input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!.evidenceId] },
      ],
    });

    expect(result.summary).toBe('Dữ kiện nổi bật: Điểm trung bình lớp là 84,6/100; Tỷ lệ hoàn thành của lớp là 55%.');
    expect(result.recommendations[0].description).toBe('Rà soát tỷ lệ hoàn thành 55%; Rà soát 2 nhiệm vụ quá hạn.');
  });

  it('uses the approved wording for a student progress recommendation', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const progress = input.evidenceCatalog.find(({ kind }) => kind === 'PROGRESS_WARNING')!;
    const result = renderTeacherAnalysisResult(input, {
      ...candidate(input.evidenceCatalog),
      recommendations: [{ action: 'FOLLOW_UP_STUDENT_PROGRESS', evidenceIds: [progress.evidenceId] }],
    });

    expect(result.recommendations[0].description).toBe('Có cảnh báo tiến độ cá nhân: thực tế 40% và kỳ vọng 70%.');
  });

  it('renders selected groups and recommendations only from validated refs', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const lowScore = input.evidenceCatalog.find(({ kind, studentId }) => kind === 'ATTENTION_REASON' && studentId === 'student-A')!;
    const topic = input.evidenceCatalog.find(({ kind }) => kind === 'WEAK_TOPIC')!;
    const result = renderTeacherAnalysisResult(input, {
      taskContractVersion: 'structured-evidence-v1',
      highlights: [topic.evidenceId],
      attentionGroups: [{ reasonCodes: ['AVERAGE_SCORE_BELOW_60'], evidenceIds: [lowScore.evidenceId] }],
      recommendations: [{ action: 'REVIEW_WEAK_TOPIC', evidenceIds: [topic.evidenceId] }],
    });
    expect(result.weakTopics).toEqual([{ topicId: 'topic-weak', topicName: 'Đại số', reason: 'Điểm trung bình chủ đề “Đại số” là 55/100.' }]);
    expect(result.attentionGroups).toEqual([{
      title: 'Nhóm cần hỗ trợ', studentIds: ['student-A'], description: 'Điểm trung bình dưới 60/100.',
    }]);
    expect(result.recommendations).toEqual([{
      title: 'Củng cố chủ đề yếu', description: 'Ôn tập “Đại số” (điểm trung bình 55/100).',
    }]);
  });

  it('renders case-16-style groups with exact members for each single- or multi-reason set', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const refsFor = (studentId: string) => input.evidenceCatalog
      .filter(({ kind, studentId: owner }) => kind === 'ATTENTION_REASON' && owner === studentId)
      .map(({ evidenceId }) => evidenceId);
    const result = renderTeacherAnalysisResult(input, {
      taskContractVersion: 'structured-evidence-v1',
      highlights: [],
      attentionGroups: [
        { reasonCodes: ['AVERAGE_SCORE_BELOW_60'], evidenceIds: refsFor('student-A') },
        { reasonCodes: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'], evidenceIds: refsFor('student-B') },
        { reasonCodes: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'], evidenceIds: refsFor('student-C') },
      ],
      recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!.evidenceId] }],
    });
    expect(result.attentionGroups.map(({ studentIds }) => studentIds)).toEqual([
      ['student-A'], ['student-B'], ['student-C'],
    ]);
    expect(result.attentionGroups[1].description).toBe('Tỷ lệ hoàn thành kế hoạch dưới 50% và có ít nhất 2 nhiệm vụ quá hạn.');
  });

  it('returns no individual claims or groups when individual evidence is absent', () => {
    const input = buildTeacherAnalysisInput({ ...snapshot, needsAttentionStudents: [], progressWarnings: [] });
    const result = renderTeacherAnalysisResult(input, candidate(input.evidenceCatalog));
    expect(result.progressIssues).toEqual([]);
    expect(result.attentionGroups).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('student-');
  });

  it('joins multiple reasons without combining different reason populations in one recommendation', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const refs = input.evidenceCatalog.filter(({ kind, studentId }) => kind === 'ATTENTION_REASON' && studentId === 'student-B');
    const validator = new AiOutputValidator();
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, {
      ...candidate(input.evidenceCatalog),
      recommendations: [{ action: 'FOLLOW_UP_ATTENTION_REASON', evidenceIds: refs.map(({ evidenceId }) => evidenceId) }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    const result = renderTeacherAnalysisResult(input, {
      taskContractVersion: 'structured-evidence-v1', highlights: [], attentionGroups: [],
      recommendations: [{ action: 'FOLLOW_UP_ATTENTION_REASON', evidenceIds: refs.slice(0, 1).map(({ evidenceId }) => evidenceId) }],
    });
    expect(result.recommendations[0].description).toContain('sinh viên được đánh dấu vì tỷ lệ hoàn thành kế hoạch dưới 50%');
  });
});
