import { TeacherAnalysisResultDto } from './teacher-analysis.dto';

export const TEACHER_TASK_CONTRACT_VERSION = 'structured-evidence-v1' as const;

export type TeacherReasonCode =
  | 'AVERAGE_SCORE_BELOW_60'
  | 'COMPLETION_RATE_BELOW_50'
  | 'OVERDUE_TASKS_AT_LEAST_2'
  | 'PROGRESS_WARNING';

export type TeacherEvidenceKind =
  | 'CLASS_AVERAGE_SCORE'
  | 'CLASS_COMPLETION'
  | 'OVERDUE_TASK_COUNT'
  | 'WEAK_TOPIC'
  | 'PROGRESS_WARNING'
  | 'ATTENTION_REASON'
  | 'CLASS_CONTEXT';

export type TeacherEvidence = {
  evidenceId: string;
  scope: 'class' | 'topic' | 'student';
  kind: TeacherEvidenceKind;
  value: number | string | { topicName: string; averageScore: number }
    | { actualProgress: number; expectedProgress: number }
    | { studentCount: number };
  topicId?: string;
  studentId?: string;
};

export type TeacherAnalysisSnapshot = {
  classId: string;
  studentCount: number;
  classAverageScore: number | null;
  topicAverageScores: Array<{
    topic: { id: string; name: string };
    averageScore: number | null;
    weakTopic: boolean;
  }>;
  classCompletionRate: number | null;
  overdueTaskCount: number;
  needsAttentionStudents: Array<{ studentId: string; reasons: string[] }>;
  progressWarnings: Array<{ studentId: string; actualProgress: number; expectedProgress: number }>;
};

export type TeacherAnalysisAiInput = {
  taskContractVersion: typeof TEACHER_TASK_CONTRACT_VERSION;
  evidenceCatalog: TeacherEvidence[];
};

export type TeacherAnalysisCandidate = {
  taskContractVersion: typeof TEACHER_TASK_CONTRACT_VERSION;
  highlights: string[];
  attentionGroups: Array<{ reasonCodes: TeacherReasonCode[]; evidenceIds: string[] }>;
  recommendations: Array<{ action: string; evidenceIds: string[] }>;
};

const attentionReasonCodes: readonly TeacherReasonCode[] = [
  'AVERAGE_SCORE_BELOW_60',
  'COMPLETION_RATE_BELOW_50',
  'OVERDUE_TASKS_AT_LEAST_2',
];

const attentionReasonText: Record<TeacherReasonCode, string> = {
  AVERAGE_SCORE_BELOW_60: 'điểm trung bình dưới 60/100',
  COMPLETION_RATE_BELOW_50: 'tỷ lệ hoàn thành kế hoạch dưới 50%',
  OVERDUE_TASKS_AT_LEAST_2: 'có ít nhất 2 nhiệm vụ quá hạn',
  PROGRESS_WARNING: 'tiến độ thực tế thấp hơn mức kỳ vọng',
};

const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const formatNumber = (value: number) => numberFormatter.format(value);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sortById<T extends { studentId: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => left.studentId.localeCompare(right.studentId));
}

function createEvidenceBuilder() {
  const evidenceCatalog: TeacherEvidence[] = [];
  return {
    evidenceCatalog,
    add(evidence: Omit<TeacherEvidence, 'evidenceId'>) {
      evidenceCatalog.push({ ...evidence, evidenceId: `F${evidenceCatalog.length + 1}` });
    },
  };
}

export function buildTeacherAnalysisInput(snapshot: TeacherAnalysisSnapshot): TeacherAnalysisAiInput {
  const builder = createEvidenceBuilder();
  if (isFiniteNumber(snapshot.classAverageScore)) {
    builder.add({ scope: 'class', kind: 'CLASS_AVERAGE_SCORE', value: snapshot.classAverageScore });
  }
  if (isFiniteNumber(snapshot.classCompletionRate)) {
    builder.add({ scope: 'class', kind: 'CLASS_COMPLETION', value: snapshot.classCompletionRate });
  }
  if (isFiniteNumber(snapshot.overdueTaskCount)) {
    builder.add({ scope: 'class', kind: 'OVERDUE_TASK_COUNT', value: snapshot.overdueTaskCount });
  }
  for (const item of [...snapshot.topicAverageScores].sort((left, right) => left.topic.id.localeCompare(right.topic.id))) {
    if (item.weakTopic && isFiniteNumber(item.averageScore)) {
      builder.add({
        scope: 'topic',
        kind: 'WEAK_TOPIC',
        topicId: item.topic.id,
        value: { topicName: item.topic.name, averageScore: item.averageScore },
      });
    }
  }
  for (const student of sortById(snapshot.needsAttentionStudents)) {
    for (const reason of [...student.reasons].sort()) {
      if (!attentionReasonCodes.includes(reason as TeacherReasonCode)) throw new Error('Unknown backend Teacher attention reason');
      builder.add({ scope: 'student', kind: 'ATTENTION_REASON', studentId: student.studentId, value: reason });
    }
  }
  for (const warning of sortById(snapshot.progressWarnings)) {
    if (isFiniteNumber(warning.actualProgress) && isFiniteNumber(warning.expectedProgress)) {
      builder.add({
        scope: 'student',
        kind: 'PROGRESS_WARNING',
        studentId: warning.studentId,
        value: { actualProgress: warning.actualProgress, expectedProgress: warning.expectedProgress },
      });
    }
  }
  builder.add({ scope: 'class', kind: 'CLASS_CONTEXT', value: { studentCount: snapshot.studentCount } });
  return { taskContractVersion: TEACHER_TASK_CONTRACT_VERSION, evidenceCatalog: builder.evidenceCatalog };
}

function reasonForEvidence(evidence: TeacherEvidence): TeacherReasonCode | undefined {
  if (evidence.kind === 'ATTENTION_REASON' && typeof evidence.value === 'string'
    && attentionReasonCodes.includes(evidence.value as TeacherReasonCode)) return evidence.value as TeacherReasonCode;
  if (evidence.kind === 'PROGRESS_WARNING') return 'PROGRESS_WARNING';
  return undefined;
}

function renderEvidenceLabel(evidence: TeacherEvidence): string {
  switch (evidence.kind) {
    case 'CLASS_AVERAGE_SCORE': return `Điểm trung bình lớp là ${formatNumber(evidence.value as number)}/100`;
    case 'CLASS_COMPLETION': return `Tỷ lệ hoàn thành của lớp là ${formatNumber(evidence.value as number)}%`;
    case 'OVERDUE_TASK_COUNT': return `Lớp có ${formatNumber(evidence.value as number)} nhiệm vụ quá hạn`;
    case 'WEAK_TOPIC': {
      const value = evidence.value as { topicName: string; averageScore: number };
      return `Điểm trung bình chủ đề “${value.topicName}” là ${formatNumber(value.averageScore)}/100`;
    }
    case 'PROGRESS_WARNING': {
      const value = evidence.value as { actualProgress: number; expectedProgress: number };
      return `Có cảnh báo tiến độ cá nhân: thực tế ${formatNumber(value.actualProgress)}% so với kỳ vọng ${formatNumber(value.expectedProgress)}%`;
    }
    case 'ATTENTION_REASON': {
      const reason = reasonForEvidence(evidence);
      if (!reason) throw new Error('Invalid Teacher attention evidence');
      return `Sinh viên được đánh dấu vì ${attentionReasonText[reason]}`;
    }
    case 'CLASS_CONTEXT': return `Sĩ số lớp là ${formatNumber((evidence.value as { studentCount: number }).studentCount)}`;
  }
}

function assertCompatibleEvidence(candidate: TeacherAnalysisCandidate, catalog: TeacherEvidence[]): Map<string, TeacherEvidence> {
  const byId = new Map(catalog.map((item) => [item.evidenceId, item]));
  const refs = [...candidate.highlights, ...candidate.attentionGroups.flatMap(({ evidenceIds }) => evidenceIds),
    ...candidate.recommendations.flatMap(({ evidenceIds }) => evidenceIds)];
  if (refs.some((id) => !byId.has(id))) throw new Error('Validated Teacher candidate contains unknown evidence');
  for (const group of candidate.attentionGroups) {
    const expected = new Set(group.reasonCodes);
    const students = new Map<string, Set<TeacherReasonCode>>();
    for (const id of group.evidenceIds) {
      const evidence = byId.get(id)!;
      const reason = reasonForEvidence(evidence);
      if (evidence.scope !== 'student' || !evidence.studentId || !reason || !expected.has(reason)) {
        throw new Error('Validated Teacher candidate contains incompatible group evidence');
      }
      const reasons = students.get(evidence.studentId) ?? new Set<TeacherReasonCode>();
      reasons.add(reason);
      students.set(evidence.studentId, reasons);
    }
    if ([...students.values()].some((reasons) => reasons.size !== expected.size || [...expected].some((reason) => !reasons.has(reason)))) {
      throw new Error('Validated Teacher candidate contains incomplete multi-reason membership');
    }
  }
  return byId;
}

function inCatalogOrder(evidenceIds: string[], catalog: TeacherEvidence[], byId: Map<string, TeacherEvidence>): TeacherEvidence[] {
  const order = new Map(catalog.map(({ evidenceId }, index) => [evidenceId, index]));
  return [...evidenceIds].sort((left, right) => order.get(left)! - order.get(right)!).map((id) => byId.get(id)!);
}

function renderAttentionGroup(group: TeacherAnalysisCandidate['attentionGroups'][number], byId: Map<string, TeacherEvidence>) {
  const students = [...new Set(group.evidenceIds.map((id) => byId.get(id)!.studentId!))].sort();
  const descriptions = group.reasonCodes.map((reason, index) => index === 0
    ? `${attentionReasonText[reason][0].toLocaleUpperCase('vi-VN')}${attentionReasonText[reason].slice(1)}`
    : attentionReasonText[reason]);
  return {
    title: group.reasonCodes.length === 1 ? 'Nhóm cần hỗ trợ' : 'Nhóm có nhiều dấu hiệu cần hỗ trợ',
    studentIds: students,
    description: `${descriptions.join(' và ')}.`,
  };
}

function renderRecommendation(recommendation: TeacherAnalysisCandidate['recommendations'][number], byId: Map<string, TeacherEvidence>) {
  const evidence = recommendation.evidenceIds.map((id) => byId.get(id)!);
  const values = evidence.map((item) => ({ item, label: renderEvidenceLabel(item) }));
  switch (recommendation.action) {
    case 'REVIEW_WEAK_TOPIC':
      return { title: 'Củng cố chủ đề yếu', description: evidence.map((item) => {
        const value = item.value as { topicName: string; averageScore: number };
        return `Ôn tập “${value.topicName}” (điểm trung bình ${formatNumber(value.averageScore)}/100)`;
      }).join('; ') + '.' };
    case 'REVIEW_CLASS_PROGRESS':
      return { title: 'Rà soát tiến độ lớp', description: values.map(({ item }) => item.kind === 'CLASS_COMPLETION'
        ? `Rà soát tỷ lệ hoàn thành ${formatNumber(item.value as number)}%`
        : `Rà soát ${formatNumber(item.value as number)} nhiệm vụ quá hạn`).join('; ') + '.' };
    case 'FOLLOW_UP_STUDENT_PROGRESS':
      return { title: 'Trao đổi về tiến độ cá nhân', description: evidence.map(({ value }) => {
        const progress = value as { actualProgress: number; expectedProgress: number };
        return `Có cảnh báo tiến độ cá nhân: thực tế ${formatNumber(progress.actualProgress)}% và kỳ vọng ${formatNumber(progress.expectedProgress)}%`;
      }).join('; ') + '.' };
    case 'FOLLOW_UP_ATTENTION_REASON': {
      const reason = reasonForEvidence(evidence[0]);
      if (!reason || evidence.some((item) => reasonForEvidence(item) !== reason)) throw new Error('Validated Teacher action mixed attention reasons');
      const count = new Set(evidence.map(({ studentId }) => studentId)).size;
      return { title: 'Theo dõi sinh viên cần chú ý', description: `Hỗ trợ ${count} sinh viên được đánh dấu vì ${attentionReasonText[reason]}.` };
    }
    case 'CHECK_CLASS_NEEDS':
      return { title: 'Khảo sát nhu cầu hỗ trợ', description: 'Trao đổi ngắn với lớp để xác định nội dung cần được hỗ trợ thêm.' };
    default: throw new Error('Validated Teacher candidate contains unsupported action');
  }
}

export function renderTeacherAnalysisResult(
  input: TeacherAnalysisAiInput,
  candidate: TeacherAnalysisCandidate,
): TeacherAnalysisResultDto {
  const byId = assertCompatibleEvidence(candidate, input.evidenceCatalog);
  const highlights = inCatalogOrder(candidate.highlights, input.evidenceCatalog, byId);
  const summary = highlights.length ? `Dữ kiện nổi bật: ${highlights.map(renderEvidenceLabel).join('; ')}.`
    : 'Dữ liệu hiện có chưa xác định được nội dung cần ưu tiên.';
  const weakTopics = input.evidenceCatalog.filter(({ kind }) => kind === 'WEAK_TOPIC').map((evidence) => {
    const value = evidence.value as { topicName: string; averageScore: number };
    return {
      topicId: evidence.topicId!,
      topicName: value.topicName,
      reason: `Điểm trung bình chủ đề “${value.topicName}” là ${formatNumber(value.averageScore)}/100.`,
    };
  });
  const progressIssues = input.evidenceCatalog.filter(({ kind }) => kind === 'PROGRESS_WARNING').map((evidence) => {
    const value = evidence.value as { actualProgress: number; expectedProgress: number };
    return {
      studentId: evidence.studentId!,
      description: `Tiến độ thực tế là ${formatNumber(value.actualProgress)}%; mức kỳ vọng là ${formatNumber(value.expectedProgress)}%.`,
    };
  });
  return {
    summary,
    weakTopics,
    progressIssues,
    attentionGroups: candidate.attentionGroups.map((group) => renderAttentionGroup(group, byId)),
    recommendations: candidate.recommendations.map((recommendation) => renderRecommendation({
      ...recommendation,
      evidenceIds: inCatalogOrder(recommendation.evidenceIds, input.evidenceCatalog, byId).map(({ evidenceId }) => evidenceId),
    }, byId)),
  };
}
