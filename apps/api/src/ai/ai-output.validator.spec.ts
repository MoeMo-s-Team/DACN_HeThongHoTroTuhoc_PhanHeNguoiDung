import { readFileSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { AI_TASK_KEYS } from './ai-task.registry';
import { AiOutputValidator } from './ai-output.validator';
import { buildTeacherAnalysisInput } from '../teacher/teacher-analysis-evidence';

const fixtures = join(__dirname, '__fixtures__', 'release1');
const schemas = join(__dirname, 'schemas', 'release1');
const stem = {
  STUDENT_LEARNING_ANALYSIS: 'student-learning-analysis',
  STUDENT_STUDY_PLAN_GENERATION: 'student-study-plan-generation',
  STUDENT_STUDY_PLAN_ADJUSTMENT: 'student-study-plan-adjustment',
  TEACHER_CLASS_ANALYSIS: 'teacher-class-analysis',
  ADMIN_FEEDBACK_GROUPING_STAGE1: 'admin-feedback-grouping-stage1',
  ADMIN_FEEDBACK_SUMMARY_STAGE2: 'admin-feedback-summary-stage2',
} as const;
const fixture = (kind: 'valid' | 'invalid', name: string) => JSON.parse(readFileSync(join(fixtures, kind, `${name}.json`), 'utf8'));
const teacherInput = () => {
  const source = fixture('valid', 'teacher-class-analysis.input');
  return buildTeacherAnalysisInput({
    classId: source.classId,
    studentCount: source.studentCount,
    classAverageScore: source.classAverageScore,
    topicAverageScores: source.topicAverageScores,
    classCompletionRate: source.classCompletionRate,
    overdueTaskCount: source.overdueTaskCount,
    needsAttentionStudents: source.needsAttentionStudents.map((student: { studentId: string }) => ({ ...student, reasons: ['AVERAGE_SCORE_BELOW_60'] })),
    progressWarnings: source.progressWarnings,
  });
};
const validTeacherCandidate = (input: ReturnType<typeof teacherInput>) => ({
  taskContractVersion: 'structured-evidence-v1',
  highlights: [],
  attentionGroups: [],
  recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!.evidenceId] }],
});

describe('AiOutputValidator', () => {
  it.each(AI_TASK_KEYS)('accepts a valid output for %s', (task) => {
    const input = task === 'TEACHER_CLASS_ANALYSIS' ? teacherInput() : fixture('valid', `${stem[task]}.input`);
    const output = task === 'STUDENT_LEARNING_ANALYSIS'
      ? { strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['Dựa trên kết quả học tập.', 'Hãy luyện thêm ví dụ thực tế và giải thích từng bước.'] }
      : task === 'TEACHER_CLASS_ANALYSIS' ? validTeacherCandidate(input as ReturnType<typeof teacherInput>)
        : fixture('valid', `${stem[task]}.output`);
    expect(new AiOutputValidator().validate(task, input, output)).toEqual({ valid: true });
  });

  it.each(AI_TASK_KEYS.filter((task) => task !== 'TEACHER_CLASS_ANALYSIS'))('rejects official invalid output cases for %s', (task) => {
    const input = fixture('valid', `${stem[task]}.input`);
    const cases = fixture('invalid', `${stem[task]}.output`);
    const validator = new AiOutputValidator();
    for (const item of cases) {
      expect(validator.validate(task, input, item.data).valid).toBe(false);
    }
  });

  it('rejects unknown task keys', () => {
    expect(() => new AiOutputValidator().validate('unknown', {}, {})).toThrow('Unknown AI task key');
  });

  it('rejects a task input that does not match its released input schema', () => {
    const validator = new AiOutputValidator();
    const output = fixture('valid', 'student-learning-analysis.output');
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', {}, output)).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', {}, {
      taskContractVersion: 'structured-evidence-v1', highlights: [], attentionGroups: [],
      recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: ['F1'] }],
    }))
      .toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
  });

  it('classifies missing required output as incomplete and rejects whitespace-only required text', () => {
    const validator = new AiOutputValidator();
    const input = fixture('valid', 'admin-feedback-summary-stage2.input');
    expect(validator.validate('ADMIN_FEEDBACK_SUMMARY_STAGE2', input, {})).toMatchObject({ valid: false, code: 'AI_INCOMPLETE_DATA' });
    expect(validator.validate('ADMIN_FEEDBACK_SUMMARY_STAGE2', input, {
      summary: '   ', priorityAreas: [], recommendations: [],
    })).toMatchObject({ valid: false, code: 'AI_INCOMPLETE_DATA' });
  });

  it('rejects outputs with invalid references, duplicate IDs, dates or task semantics', () => {
    const validator = new AiOutputValidator();
    const learning = fixture('valid', 'student-learning-analysis.input');
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', learning, {
      strengths: [], areasToImprove: [], reasons: [], priorityTopics: [{ topicId: 'outside', reason: 'x' }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    const plan = fixture('valid', 'student-study-plan-generation.input');
    expect(validator.validate('STUDENT_STUDY_PLAN_GENERATION', plan, {
      planTitle: 'Plan', tasks: [{ title: 'Task', topicId: 'outside', goal: 'Goal', expectedMinutes: 1,
        dueDate: plan.targetDeadline, priority: 'LOW', reason: null }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(validator.validate('STUDENT_STUDY_PLAN_GENERATION', plan, {
      planTitle: 'Plan', tasks: [{ title: 'Task', topicId: plan.topics[0].topicId, goal: 'Goal', expectedMinutes: -1,
        dueDate: plan.planningStartAt, priority: 'LOW', reason: null }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    const adjustment = fixture('valid', 'student-study-plan-adjustment.input');
    expect(validator.validate('STUDENT_STUDY_PLAN_ADJUSTMENT', adjustment, {
      changes: [{ taskId: 'outside', expectedMinutes: 1 }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    const teacher = teacherInput();
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', teacher, {
      ...validTeacherCandidate(teacher),
      recommendations: [{ action: 'REVIEW_WEAK_TOPIC', evidenceIds: ['outside'] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    const grouping = fixture('valid', 'admin-feedback-grouping-stage1.input');
    const duplicatedGroups = {
      issueGroups: [{ title: 'First', summary: 'Summary', feedbackIds: ['feedback_1', 'feedback_1'] },
        { title: 'Second', summary: 'Summary', feedbackIds: ['feedback_1'] }],
    };
    const unchangedGroups = structuredClone(duplicatedGroups);
    expect(validator.validate('ADMIN_FEEDBACK_GROUPING_STAGE1', grouping, duplicatedGroups)).toEqual({ valid: true });
    expect(duplicatedGroups).toEqual(unchangedGroups);
    expect(validator.validate('ADMIN_FEEDBACK_GROUPING_STAGE1', grouping, {
      issueGroups: [{ title: 'First', summary: 'Summary', feedbackIds: ['foreign'] }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
  });

  it('accepts simple Vietnamese MVP commentary and rejects AI-generated classifications', () => {
    const input = fixture('valid', 'student-learning-analysis.input');
    const validator = new AiOutputValidator();

    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [],
      reasons: ['Bạn đang tiến bộ dựa trên kết quả đã có.', 'Thử giải thêm bài tập về chủ đề đang học.'],
    })).toEqual({ valid: true });

    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: ['Data structures is a strength'],
      areasToImprove: [],
      priorityTopics: [],
      reasons: ['Bạn có nền tảng ban đầu.', 'Ôn lại một ví dụ.'],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [],
      areasToImprove: [],
      priorityTopics: [],
      reasons: ['Bạn có nền tảng ban đầu.'],
    })).toMatchObject({ valid: false, code: 'AI_INCOMPLETE_DATA' });

    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [],
      areasToImprove: [],
      priorityTopics: [],
      reasons: ['Bạn có nền tảng ban đầu.', 'Gợi ý một.', 'Gợi ý hai.', 'Gợi ý ba.', 'Gợi ý bốn.'],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });

    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [],
      reasons: ['Kết quả hiện tại cho thấy bạn có thể tiếp tục rèn luyện.', 'Hãy thử thêm bài tập mới và xem lại lời giải để củng cố cách suy luận.'],
    })).toEqual({ valid: true });
  });

  it('rejects non-Vietnamese or topic-classifying analysis commentary', () => {
    const input = fixture('valid', 'student-learning-analysis.input');
    const validator = new AiOutputValidator();
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['所有主题都很好。', '继续学习并复习内容。'],
    })).toMatchObject({ valid: false, category: 'semantic' });
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['根据 kết quả đã có tiếp tục luyện tập.', 'Hãy luyện thêm ví dụ thực tế.'],
    })).toMatchObject({ valid: false, category: 'semantic' });
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['Mọi chủ đề đều tốt.', 'Tiếp tục học theo kế hoạch hiện tại.'],
    })).toMatchObject({ valid: false, category: 'semantic' });
    expect(validator.validate('STUDENT_LEARNING_ANALYSIS', input, {
      strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['Dựa trên dữ liệu đã có.', 'Bạn đạt 90 điểm ở các chủ đề đã học.'],
    })).toMatchObject({ valid: false, category: 'semantic' });
  });

  it('accepts an output valid under the exact Ollama MVP schema', () => {
    const schema = JSON.parse(readFileSync(join(__dirname, '../../../../ai/app/schemas/demo/student-learning-analysis.mvp.output.schema.json'), 'utf8'));
    const output = {
      strengths: [],
      areasToImprove: [],
      priorityTopics: [],
      reasons: ['Kết quả đánh giá đã được tổng hợp để bạn theo dõi việc học.', 'Luyện thêm bài tập thực hành và tự giải thích từng bước giải.'],
    };
    const demoSchemaValidator = new Ajv2020({ allErrors: true }).compile(schema);
    const input = fixture('valid', 'student-learning-analysis.input');

    expect(demoSchemaValidator(output)).toBe(true);
    expect(new AiOutputValidator().validate('STUDENT_LEARNING_ANALYSIS', input, output)).toEqual({ valid: true });
  });

  it('classifies empty plan content and blank nested required text as incomplete', () => {
    const validator = new AiOutputValidator();
    const input = fixture('valid', 'student-study-plan-generation.input');
    expect(validator.validate('STUDENT_STUDY_PLAN_GENERATION', input, { planTitle: 'Plan', tasks: [] }))
      .toMatchObject({ valid: false, code: 'AI_INCOMPLETE_DATA' });
    expect(validator.validate('STUDENT_STUDY_PLAN_GENERATION', input, {
      planTitle: 'Plan', tasks: [{ title: ' ', topicId: input.topics[0].topicId, goal: 'Goal', expectedMinutes: 1,
        dueDate: input.planningStartAt, priority: 'LOW', reason: null }],
    })).toMatchObject({ valid: false, code: 'AI_INCOMPLETE_DATA' });
  });

  it('accepts partial adjustment fields and rejects changes without a valid positive update', () => {
    const validator = new AiOutputValidator();
    const input = fixture('valid', 'student-study-plan-adjustment.input');
    expect(validator.validate('STUDENT_STUDY_PLAN_ADJUSTMENT', input, {
      changes: [{ taskId: 'task_1', expectedMinutes: 60 }],
    })).toEqual({ valid: true });
    expect(validator.validate('STUDENT_STUDY_PLAN_ADJUSTMENT', input, {
      changes: [{ taskId: 'task_1', expectedMinutes: 0, dueDate: input.plan.startDate }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(validator.validate('STUDENT_STUDY_PLAN_ADJUSTMENT', input, {
      changes: [{ taskId: 'task_1', reason: 'No field change' }],
    })).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
  });

  it('does not coerce or mutate an E6 parsed object', () => {
    const validator = new AiOutputValidator();
    const input = fixture('valid', 'student-study-plan-generation.input');
    const output = { planTitle: 'Plan', tasks: [{ title: 'Task', topicId: input.topics[0].topicId, goal: 'Goal', expectedMinutes: '30',
      dueDate: input.planningStartAt, priority: 'LOW', reason: null }] };
    const original = structuredClone(output);
    expect(validator.validate('STUDENT_STUDY_PLAN_GENERATION', input, output)).toMatchObject({ valid: false, code: 'AI_INVALID_STRUCTURE' });
    expect(output).toEqual(original);
  });

  it('fails closed when a released schema cannot compile', () => {
    const brokenDir = mkdtempSync(join(tmpdir(), 'ai-schema-'));
    try {
      cpSync(schemas, brokenDir, { recursive: true });
      const file = join(brokenDir, 'student-learning-analysis.output.schema.json');
      writeFileSync(file, JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', unsupportedKeyword: true }));
      expect(() => new AiOutputValidator(brokenDir)).toThrow();
    } finally {
      rmSync(brokenDir, { recursive: true, force: true });
    }
  });
});
