export const AI_TASK_KEYS = Object.freeze([
  'STUDENT_LEARNING_ANALYSIS',
  'STUDENT_STUDY_PLAN_GENERATION',
  'STUDENT_STUDY_PLAN_ADJUSTMENT',
  'TEACHER_CLASS_ANALYSIS',
  'ADMIN_FEEDBACK_GROUPING_STAGE1',
  'ADMIN_FEEDBACK_SUMMARY_STAGE2',
] as const);

export type AiTaskKey = (typeof AI_TASK_KEYS)[number];

export type AiTaskDefinition = {
  inputSchema: string;
  outputSchema: string;
  contractVersion: '1.0';
  schemaPackVersion: 'release1' | 'release2' | 'teacher-evidence1';
  taskContractVersion?: string;
  promptVersion: string;
  validateSemantics: (input: Record<string, unknown>, output: Record<string, unknown>) => AiSemanticFailure | undefined;
};

export type AiSemanticFailure = {
  code: 'AI_INCOMPLETE_DATA' | 'AI_INVALID_STRUCTURE';
  reason: string;
  path: string;
  rule: string;
};

const hasNonBlank = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const hasVietnameseDiacritics = (value: string) => /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(value);
const objects = (value: unknown) => value as Record<string, unknown>[];
const object = (value: unknown) => value as Record<string, unknown>;
const unique = (values: unknown[]) => new Set(values).size === values.length;
const inSet = (value: unknown, values: unknown[]) => values.includes(value);
const incomplete = (reason: string, path = '', rule = 'semantic'): AiSemanticFailure => ({ code: 'AI_INCOMPLETE_DATA', reason, path, rule });
const invalid = (reason: string, path = '', rule = 'semantic'): AiSemanticFailure => ({ code: 'AI_INVALID_STRUCTURE', reason, path, rule });
const datesWithin = (value: unknown, start: unknown, end: unknown) =>
  typeof value === 'string' && typeof start === 'string' && typeof end === 'string'
  && Date.parse(value) >= Date.parse(start) && Date.parse(value) <= Date.parse(end);

const definitions: Record<AiTaskKey, AiTaskDefinition> = {
  STUDENT_LEARNING_ANALYSIS: {
    inputSchema: 'student-learning-analysis.input.schema.json',
    outputSchema: 'student-learning-analysis.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'release1',
    promptVersion: 'stu-learning-analysis-v3',
    validateSemantics: (_input, output) => {
      for (const field of ['strengths', 'areasToImprove', 'priorityTopics'] as const) {
        if ((output[field] as unknown[]).length) return invalid('AI must not classify assessment topics', `/${field}`, 'backend_owned_classification');
      }
      const reasons = output.reasons as unknown[];
      if (reasons.length < 2) return incomplete('AI must return one comment and one to three suggestions', '/reasons', 'comment_and_suggestion_count');
      if (reasons.length > 4) return invalid('AI must return no more than three suggestions', '/reasons', 'max_suggestions');
      if (reasons.some((item) => !hasNonBlank(item))) return incomplete('AI output contains blank required text', '/reasons/*', 'non_blank_required_text');
      const assessments = objects(_input.assessments);
      const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const forbiddenClassifications = /\d|\b(good|strong|weak|priority|tot|manh|yeu|uu tien)\b|\b(tat ca|moi)\b.{0,30}\b(chu de|topic)\b|\b(chu de|topic)\b.{0,30}\b(tat ca|moi)\b/;
      for (const [index, reason] of reasons.entries()) {
        if (!hasVietnameseDiacritics(String(reason)) || /[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}]/u.test(String(reason))) {
          return invalid('AI commentary must be Vietnamese', `/reasons/${index}`, 'vietnamese_language');
        }
        const text = normalized(String(reason));
        if (assessments.some((item) => typeof item.topicName === 'string' && text.includes(normalized(item.topicName)))
          || forbiddenClassifications.test(text)) {
          return invalid('AI commentary must not state Topic names or mastery classifications', `/reasons/${index}`, 'backend_owned_mastery');
        }
      }
      return undefined;
    },
  },
  STUDENT_STUDY_PLAN_GENERATION: {
    inputSchema: 'student-study-plan-generation.input.schema.json',
    outputSchema: 'student-study-plan-generation.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'release1',
    promptVersion: 'stu-study-plan-v1',
    validateSemantics: (input, output) => {
      const topicIds = objects(input.topics).map((item) => item.topicId);
      const tasks = objects(output.tasks);
      if (tasks.length === 0) return incomplete('AI output must contain at least one task');
      if (!hasNonBlank(output.planTitle) || tasks.some((task) => !hasNonBlank(task.title) || !hasNonBlank(task.goal) || (task.reason !== null && !hasNonBlank(task.reason)))) return incomplete('AI output contains blank required text');
      if (tasks.some((task) => typeof task.expectedMinutes !== 'number' || task.expectedMinutes <= 0)) return invalid('AI output contains a non-positive expectedMinutes');
      if (tasks.some((task) => !inSet(task.topicId, topicIds) || !datesWithin(task.dueDate, input.planningStartAt, input.targetDeadline))) return invalid('AI output contains an invalid topicId or dueDate');
      return undefined;
    },
  },
  STUDENT_STUDY_PLAN_ADJUSTMENT: {
    inputSchema: 'student-study-plan-adjustment.input.schema.json',
    outputSchema: 'student-study-plan-adjustment.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'release2',
    promptVersion: 'stu-study-adjust-v2',
    validateSemantics: (input, output) => {
      const tasks = objects(output.changes);
      const allowedIds = objects(input.todoTasks).map((item) => item.taskId);
      if (tasks.length === 0) return incomplete('AI output must contain at least one change');
      if (tasks.some((task) => !inSet(task.taskId, allowedIds)) || !unique(tasks.map((task) => task.taskId))) return invalid('AI output contains an invalid or duplicate taskId');
      if (tasks.some((task) => !['expectedMinutes', 'dueDate', 'priority'].some((field) => task[field] !== undefined))) return invalid('AI output contains a change with no mutable field');
      if (tasks.some((task) => task.expectedMinutes !== undefined && (typeof task.expectedMinutes !== 'number' || task.expectedMinutes <= 0))) return invalid('AI output contains a non-positive expectedMinutes');
      if (tasks.some((task) => task.dueDate !== undefined && !datesWithin(task.dueDate, object(input.plan).startDate, object(input.plan).endDate))) return invalid('AI output contains an invalid dueDate');
      if (tasks.some((task) => task.reason !== undefined && !hasNonBlank(task.reason))) return incomplete('AI output contains blank required text');
      return undefined;
    },
  },
  TEACHER_CLASS_ANALYSIS: {
    inputSchema: 'teacher-class-analysis.input.schema.json',
    outputSchema: 'teacher-class-analysis.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'teacher-evidence1',
    taskContractVersion: 'structured-evidence-v1',
    promptVersion: 'tea-class-evidence-v3',
    validateSemantics: (input, output) => {
      if (input.taskContractVersion !== 'structured-evidence-v1' || output.taskContractVersion !== 'structured-evidence-v1') {
        return invalid('Teacher task contract version does not match the registered structured-evidence version', '/taskContractVersion', 'const');
      }
      const catalog = objects(input.evidenceCatalog);
      const evidenceIds = catalog.map((item) => item.evidenceId);
      if (!unique(evidenceIds)) return invalid('Teacher evidence IDs must be unique', '/evidenceCatalog', 'unique');
      const byId = new Map(catalog.map((item) => [item.evidenceId, item]));
      const candidateRefs = [
        ...objects(output.highlights),
        ...objects(output.attentionGroups).flatMap((group) => group.evidenceIds as unknown[]),
        ...objects(output.recommendations).flatMap((recommendation) => recommendation.evidenceIds as unknown[]),
      ];
      if (candidateRefs.some((id) => !byId.has(id))) return invalid('Teacher candidate contains an unknown evidence reference', '/evidenceIds', 'evidence_reference');

      const groupedStudents = new Set<string>();
      for (const group of objects(output.attentionGroups)) {
        const reasonCodes = group.reasonCodes as string[];
        const expectedReasons = new Set(reasonCodes);
        const students = new Map<string, Set<string>>();
        for (const id of group.evidenceIds as string[]) {
          const evidence = byId.get(id)!;
          const reason = evidence.kind === 'ATTENTION_REASON' ? evidence.value
            : evidence.kind === 'PROGRESS_WARNING' ? 'PROGRESS_WARNING' : undefined;
          if (evidence.scope !== 'student' || typeof evidence.studentId !== 'string' || typeof reason !== 'string'
            || !expectedReasons.has(reason)) return invalid('Teacher group contains evidence outside its selected reasons', '/attentionGroups', 'reason_scope');
          const reasons = students.get(evidence.studentId) ?? new Set<string>();
          reasons.add(reason);
          students.set(evidence.studentId, reasons);
        }
        if ([...students.values()].some((reasons) => reasons.size !== expectedReasons.size
          || [...expectedReasons].some((reason) => !reasons.has(reason)))) {
          return invalid('Every student in a multi-reason group must have evidence for every selected reason', '/attentionGroups', 'complete_reason_set');
        }
        for (const studentId of students.keys()) {
          if (groupedStudents.has(studentId)) return invalid('A student cannot be repeated across Teacher groups', '/attentionGroups', 'unique_student_group');
          groupedStudents.add(studentId);
        }
      }

      for (const recommendation of objects(output.recommendations)) {
        const evidence = (recommendation.evidenceIds as string[]).map((id) => byId.get(id)!);
        const compatible = recommendation.action === 'REVIEW_WEAK_TOPIC'
          ? evidence.every((item) => item.scope === 'topic' && item.kind === 'WEAK_TOPIC')
          : recommendation.action === 'REVIEW_CLASS_PROGRESS'
            ? evidence.every((item) => item.scope === 'class' && (
              item.kind === 'CLASS_COMPLETION' ? typeof item.value === 'number' && item.value < 100
                : item.kind === 'OVERDUE_TASK_COUNT' ? typeof item.value === 'number' && item.value > 0 : false
            ))
            : recommendation.action === 'FOLLOW_UP_STUDENT_PROGRESS'
              ? evidence.every((item) => item.scope === 'student' && item.kind === 'PROGRESS_WARNING')
              : recommendation.action === 'FOLLOW_UP_ATTENTION_REASON'
                ? evidence.every((item) => item.scope === 'student' && item.kind === 'ATTENTION_REASON')
                  && new Set(evidence.map((item) => item.value)).size === 1
                : recommendation.action === 'CHECK_CLASS_NEEDS'
                  ? evidence.length === 1 && evidence[0].scope === 'class' && evidence[0].kind === 'CLASS_CONTEXT'
                  : false;
        if (!compatible) return invalid('Teacher action is incompatible with its selected evidence', '/recommendations', 'action_evidence_compatibility');
      }
      return undefined;
    },
  },
  ADMIN_FEEDBACK_GROUPING_STAGE1: {
    inputSchema: 'admin-feedback-grouping-stage1.input.schema.json',
    outputSchema: 'admin-feedback-grouping-stage1.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'release1',
    promptVersion: 'adm-feedback-group-v1',
    validateSemantics: (input, output) => {
      const feedbackIds = objects(input.feedback).map((item) => item.feedbackId);
      for (const group of objects(output.issueGroups)) {
        const ids = group.feedbackIds as unknown[];
        if (ids.some((id) => !inSet(id, feedbackIds))) return invalid('AI output contains an unknown feedbackId');
      }
      if (objects(output.issueGroups).some((item) => !hasNonBlank(item.title) || !hasNonBlank(item.summary))) return incomplete('AI output contains blank required text');
      return undefined;
    },
  },
  ADMIN_FEEDBACK_SUMMARY_STAGE2: {
    inputSchema: 'admin-feedback-summary-stage2.input.schema.json',
    outputSchema: 'admin-feedback-summary-stage2.output.schema.json',
    contractVersion: '1.0',
    schemaPackVersion: 'release1',
    promptVersion: 'adm-feedback-summary-v1',
    validateSemantics: (_input, output) => {
      if (!hasNonBlank(output.summary)
        || objects(output.recommendations).some((item) => !hasNonBlank(item.title) || !hasNonBlank(item.description))) return incomplete('AI output contains blank required text');
      if ((output.priorityAreas as unknown[]).some((item) => !hasNonBlank(item))) return incomplete('AI output contains blank required text');
      return undefined;
    },
  },
};

export function getAiTaskDefinition(task: string): AiTaskDefinition | undefined {
  return Object.hasOwn(definitions, task) ? definitions[task as AiTaskKey] : undefined;
}
