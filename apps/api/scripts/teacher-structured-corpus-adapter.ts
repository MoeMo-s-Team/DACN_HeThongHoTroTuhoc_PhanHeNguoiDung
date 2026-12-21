import { buildTeacherAnalysisInput, TeacherAnalysisAiInput, TeacherAnalysisSnapshot } from '../src/teacher/teacher-analysis-evidence';

export type TeacherStructuredCorpusCase = {
  caseId: string;
  group: 'typical' | 'boundary';
  focus: string;
  input: TeacherAnalysisSnapshot;
};

export type AdaptedTeacherStructuredCase = Omit<TeacherStructuredCorpusCase, 'input'> & {
  input: TeacherAnalysisAiInput;
};

export function parseTeacherStructuredCorpus(contents: string): TeacherStructuredCorpusCase[] {
  const lines = contents.split(/\r?\n/u).filter((line) => line.trim().length > 0);
  if (lines.length !== 20) throw new Error(`Structured Teacher corpus must contain 20 cases; found ${lines.length}.`);

  const rows = lines.map((line, index) => {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`Structured Teacher corpus line ${index + 1} is not valid JSON.`);
    }
    if (!isCorpusCase(value)) throw new Error(`Structured Teacher corpus line ${index + 1} has an invalid case shape.`);
    return value;
  });

  if (new Set(rows.map(({ caseId }) => caseId)).size !== rows.length) {
    throw new Error('Structured Teacher corpus case IDs must be unique.');
  }
  if (rows.filter(({ group }) => group === 'typical').length !== 10
    || rows.filter(({ group }) => group === 'boundary').length !== 10) {
    throw new Error('Structured Teacher corpus must contain 10 typical and 10 boundary cases.');
  }
  return rows;
}

export function adaptTeacherCorpusCase(item: TeacherStructuredCorpusCase): AdaptedTeacherStructuredCase {
  return {
    caseId: item.caseId,
    group: item.group,
    focus: item.focus,
    // Share backend evidence construction so IDs, ordering, null handling and scope cannot drift.
    input: buildTeacherAnalysisInput(item.input),
  };
}

export function adaptAndValidateTeacherCorpusCase(
  item: TeacherStructuredCorpusCase,
  validateSourceInput: (value: unknown) => boolean,
  validateStructuredInput: (value: unknown) => boolean,
): AdaptedTeacherStructuredCase {
  if (!validateSourceInput(item.input)) throw new Error(`Source Teacher corpus input is invalid for ${item.caseId}.`);
  const adapted = adaptTeacherCorpusCase(item);
  if (!validateStructuredInput(adapted.input)) {
    throw new Error(`Adapted teacher-evidence1 input is invalid for ${item.caseId}.`);
  }
  return adapted;
}

function isCorpusCase(value: unknown): value is TeacherStructuredCorpusCase {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.caseId === 'string' && candidate.caseId.length > 0
    && (candidate.group === 'typical' || candidate.group === 'boundary')
    && typeof candidate.focus === 'string' && candidate.focus.length > 0
    && typeof candidate.input === 'object' && candidate.input !== null && !Array.isArray(candidate.input);
}
