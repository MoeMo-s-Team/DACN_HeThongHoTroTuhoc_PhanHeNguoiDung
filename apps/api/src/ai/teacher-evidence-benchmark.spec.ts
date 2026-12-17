import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  adaptAndValidateTeacherCorpusCase,
  adaptTeacherCorpusCase,
  TeacherStructuredCorpusCase,
} from '../../scripts/teacher-structured-corpus-adapter';
import {
  assertStructuredManifest,
  assertRenderedTeacherAnalysisResult,
  appendStructuredCaseCapture,
  evaluateStructuredRun,
  findCandidateReferenceViolations,
  parseStructuredBenchmarkArgs,
  selectStructuredCases,
} from '../../scripts/benchmark-teacher-evidence';
import {
  buildTeacherAnalysisInput,
  renderTeacherAnalysisResult,
  TeacherAnalysisSnapshot,
} from '../teacher/teacher-analysis-evidence';
import { AiOutputValidator } from './ai-output.validator';

const snapshot: TeacherAnalysisSnapshot = {
  classId: 'synthetic-class-a',
  studentCount: 3,
  classAverageScore: 72.4,
  topicAverageScores: [
    { topic: { id: 'topic-a', name: 'Đại số' }, averageScore: 54.2, weakTopic: true },
    { topic: { id: 'topic-b', name: 'Hình học' }, averageScore: 81, weakTopic: false },
  ],
  classCompletionRate: 68.5,
  overdueTaskCount: 2,
  needsAttentionStudents: [{ studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
  progressWarnings: [{ studentId: 'student-a', actualProgress: 35, expectedProgress: 65 }],
};

const corpusCase: TeacherStructuredCorpusCase = {
  caseId: 'teacher-01-balanced-single-weak',
  group: 'typical',
  focus: 'Synthetic adapter fixture',
  input: snapshot,
};

const manifest = {
  contractVersion: '1.0',
  modelName: 'qwen2.5:7b-instruct-q4_K_M',
  modelDigest: 'a'.repeat(64),
  quantization: 'Q4_K_M',
  ollama: { version: '0.40.15', runtimeModel: 'qwen2.5:7b-instruct-q4_K_M', options: { num_ctx: 4096 } },
  promptVersions: { TEACHER_CLASS_ANALYSIS: 'tea-class-evidence-v3' },
  taskSchemaPacks: { TEACHER_CLASS_ANALYSIS: 'teacher-evidence1' },
};

describe('Teacher structured-evidence benchmark harness', () => {
  it('adapts a corpus snapshot through the backend evidence builder without changing its catalog', () => {
    const adapted = adaptTeacherCorpusCase(corpusCase);
    expect(adapted.input).toEqual(buildTeacherAnalysisInput(snapshot));
    expect(adapted.input.taskContractVersion).toBe('structured-evidence-v1');
    expect(adapted.input.evidenceCatalog.map(({ evidenceId }) => evidenceId)).toEqual(
      adapted.input.evidenceCatalog.map((_, index) => `F${index + 1}`),
    );
  });

  it('rejects malformed source corpus snapshots before building an evidence catalog', () => {
    const isCompleteSourceSnapshot = (value: unknown) => typeof value === 'object' && value !== null
      && Array.isArray((value as TeacherAnalysisSnapshot).needsAttentionStudents)
      && Array.isArray((value as TeacherAnalysisSnapshot).progressWarnings)
      && Array.isArray((value as TeacherAnalysisSnapshot).topicAverageScores);
    expect(() => adaptAndValidateTeacherCorpusCase(corpusCase, isCompleteSourceSnapshot, () => true)).not.toThrow();
    expect(() => adaptAndValidateTeacherCorpusCase({
      ...corpusCase,
      input: { ...snapshot, needsAttentionStudents: undefined } as unknown as TeacherAnalysisSnapshot,
    }, isCompleteSourceSnapshot, () => true)).toThrow(/source.*invalid/i);
  });

  it('rejects runtime schema assets that differ from the NestJS schema pack', () => {
    const root = resolveRepositoryRoot();
    const runtimeSchema = readFileSync(join(root, 'ai/app/schemas/teacher-evidence1/teacher-class-analysis.input.schema.json'));
    const apiSchema = readFileSync(join(root, 'apps/api/src/ai/schemas/teacher-evidence1/teacher-class-analysis.input.schema.json'));
    expect(runtimeSchema.equals(apiSchema)).toBe(true);
  });

  it('accepts only the registered structured-evidence prompt and schema-pack tuple', () => {
    expect(() => assertStructuredManifest(manifest)).not.toThrow();
    expect(() => assertStructuredManifest({
      ...manifest,
      promptVersions: { TEACHER_CLASS_ANALYSIS: 'tea-class-v23' },
    })).toThrow(/tuple/i);
    expect(() => assertStructuredManifest({
      ...manifest,
      taskSchemaPacks: { TEACHER_CLASS_ANALYSIS: 'release1' },
    })).toThrow(/tuple/i);
  });

  it('parses prepare-only and selected-run command options', () => {
    expect(parseStructuredBenchmarkArgs(['--prepare-only', '--case-id', 'teacher-01-balanced-single-weak']))
      .toMatchObject({ prepareOnly: true, caseIds: ['teacher-01-balanced-single-weak'] });
    expect(parseStructuredBenchmarkArgs(['--case-id', 'a,b', '--case-id', 'c']).caseIds).toEqual(['a', 'b', 'c']);
    expect(() => parseStructuredBenchmarkArgs(['--case-id', 'a', '--case-id', 'a'])).toThrow(/duplicate/i);
  });

  it('rejects unknown candidate references through the backend validator', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const context = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!;
    const candidate = {
      taskContractVersion: 'structured-evidence-v1',
      highlights: ['F999'],
      attentionGroups: [],
      recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [context.evidenceId] }],
    };
    const validator = new AiOutputValidator(
      join(resolveRepositoryRoot(), 'apps/api/src/ai/schemas/release1'),
      join(resolveRepositoryRoot(), 'apps/api/src/ai/schemas/teacher-evidence1'),
    );
    expect(validator.validate('TEACHER_CLASS_ANALYSIS', input, candidate)).toMatchObject({
      valid: false,
      category: 'semantic',
    });
  });

  it('counts action-value compatibility errors as reference-boundary violations', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const completion = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_COMPLETION')!;
    const classContext = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!;
    const candidate = {
      taskContractVersion: 'structured-evidence-v1' as const,
      highlights: [],
      attentionGroups: [],
      recommendations: [
        { action: 'REVIEW_CLASS_PROGRESS', evidenceIds: [completion.evidenceId] },
        { action: 'CHECK_CLASS_NEEDS', evidenceIds: [classContext.evidenceId] },
      ],
    };
    const impossibleCompletionInput = {
      ...input,
      evidenceCatalog: input.evidenceCatalog.map((item) => item.evidenceId === completion.evidenceId ? { ...item, value: 100 } : item),
    };
    expect(findCandidateReferenceViolations(impossibleCompletionInput, candidate)).toContain('RECOMMENDATION_EVIDENCE_COMPATIBILITY');
  });

  it('selects one or many known cases and rejects unknown or duplicate IDs', () => {
    const cases = [corpusCase, { ...corpusCase, caseId: 'teacher-02-two-weak-topics' }];
    expect(selectStructuredCases(cases, ['teacher-02-two-weak-topics'])).toEqual([cases[1]]);
    expect(selectStructuredCases(cases, ['teacher-01-balanced-single-weak', 'teacher-02-two-weak-topics'])).toEqual(cases);
    expect(() => selectStructuredCases(cases, ['missing-case'])).toThrow(/unknown/i);
    expect(() => selectStructuredCases(cases, ['teacher-01-balanced-single-weak', 'teacher-01-balanced-single-weak']))
      .toThrow(/duplicate/i);
  });

  it('checks rendered section references against the adapted catalog and candidate', () => {
    const input = buildTeacherAnalysisInput(snapshot);
    const classAverage = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_AVERAGE_SCORE')!;
    const attention = input.evidenceCatalog.find(({ kind }) => kind === 'ATTENTION_REASON')!;
    const classContext = input.evidenceCatalog.find(({ kind }) => kind === 'CLASS_CONTEXT')!;
    const candidate = {
      taskContractVersion: 'structured-evidence-v1' as const,
      highlights: [classAverage.evidenceId],
      attentionGroups: [{ reasonCodes: ['AVERAGE_SCORE_BELOW_60' as const], evidenceIds: [attention.evidenceId] }],
      recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [classContext.evidenceId] }],
    };
    const rendered = renderTeacherAnalysisResult(input, candidate);

    expect(() => assertRenderedTeacherAnalysisResult(input, candidate, rendered)).not.toThrow();
    expect(() => assertRenderedTeacherAnalysisResult(input, candidate, {
      ...rendered,
      attentionGroups: [{ ...rendered.attentionGroups[0], studentIds: ['student-not-in-evidence'] }],
    })).toThrow(/reference|evidence|student/i);
    expect(() => assertRenderedTeacherAnalysisResult(input, candidate, {
      ...rendered,
      weakTopics: [...rendered.weakTopics, { ...rendered.weakTopics[0], topicId: 'unknown-topic' }],
    })).toThrow(/reference|evidence|topic/i);
  });

  it('writes failed attempts to JSONL captures with no rendered result', () => {
    const directory = mkdtempSync(join(tmpdir(), 'teacher-evidence-benchmark-'));
    const capturePath = join(directory, 'captures.jsonl');
    const capture = {
      caseId: corpusCase.caseId,
      focus: corpusCase.focus,
      input: adaptTeacherCorpusCase(corpusCase).input,
      transportError: 'HTTP_503',
      candidate: null,
      validation: null,
      renderedResult: null,
    };
    try {
      writeFileSync(capturePath, '');
      appendStructuredCaseCapture(capturePath, capture);
      const rows = readFileSync(capturePath, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ caseId: corpusCase.caseId, transportError: 'HTTP_503', candidate: null, renderedResult: null });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('uses full-screen thresholds only for all 20 cases and counts failed attempts in rates', () => {
    const passing = Array.from({ length: 20 }, () => ({ timeout: false, schemaPass: true, semanticPass: true, referenceViolation: false, renderViolation: false }));
    expect(evaluateStructuredRun(passing, false).status).toBe('PENDING_MANUAL_QUALITY_REVIEW');
    expect(evaluateStructuredRun(passing.slice(0, 1), true)).toMatchObject({ status: 'DIAGNOSTIC_ONLY', diagnosticChecksPass: true });
    expect(evaluateStructuredRun([{ ...passing[0], schemaPass: false }], true)).toMatchObject({ status: 'DIAGNOSTIC_ONLY', diagnosticChecksPass: false });
    expect(evaluateStructuredRun(passing, false, true).status).toBe('PREPARED_ONLY');
    expect(evaluateStructuredRun([...passing.slice(1), { ...passing[0], schemaPass: false }], false).metrics.schemaPassRate)
      .toBe(0.95);
  });
});

function resolveRepositoryRoot(): string {
  return join(__dirname, '../../../..');
}
