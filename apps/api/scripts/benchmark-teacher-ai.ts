import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import dotenv from 'dotenv';
import { performance } from 'node:perf_hooks';
import { AiOutputValidator } from '../src/ai/ai-output.validator';
import { getAiTaskDefinition } from '../src/ai/ai-task.registry';

const repoRoot = resolve(__dirname, '../../..');
const task = 'TEACHER_CLASS_ANALYSIS' as const;
const runtimeTimeoutMs = 60_000;
const schemaDir = join(repoRoot, 'apps/api/src/ai/schemas/release1');
const corpusPath = join(repoRoot, 'ai/benchmark/teacher/teacher-class-analysis-cases-v2.jsonl');

type Manifest = {
  contractVersion: string;
  modelName: string;
  modelDigest: string;
  quantization: string;
  ollama: { version: string; runtimeModel: string; options: Record<string, unknown> };
  promptVersions: Record<string, string>;
};

type TeacherScreenOutcome = {
  timeout: boolean;
  schemaPass: boolean;
  semanticPass: boolean;
  referenceBoundaryViolation: boolean;
  contentRegressionFindings?: string[];
};

type CorpusCase = {
  caseId: string;
  group: 'typical' | 'boundary';
  focus: string;
  input: Record<string, unknown>;
};

export function parseBenchmarkArgs(args: string[]): { caseIds?: string[]; manifestPath: string } {
  if (args[0] === '--') args = args.slice(1);
  const selected: string[] = [];
  let manifestPath = 'deployment/model-manifest.json';
  let manifestSpecified = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--case-id') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--case-id requires at least one caseId.');
      selected.push(...value.split(',').map((caseId) => caseId.trim()).filter(Boolean));
      index += 1;
      continue;
    }
    if (args[index] === '--manifest') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--manifest requires a path.');
      if (manifestSpecified) throw new Error('--manifest can only be specified once.');
      manifestPath = value;
      manifestSpecified = true;
      index += 1;
      continue;
    }
    throw new Error(`Unknown option: ${args[index]}`);
  }
  if (selected.length > 0 && new Set(selected).size !== selected.length) {
    throw new Error('Duplicate caseId in selection.');
  }
  return { caseIds: selected.length ? selected : undefined, manifestPath };
}

export function parseCaseIdSelection(args: string[]): string[] | undefined {
  return parseBenchmarkArgs(args).caseIds;
}

export function selectCorpusCases<T extends { caseId: string }>(corpus: T[], selectedCaseIds?: string[]): T[] {
  if (!selectedCaseIds) return corpus;
  if (selectedCaseIds.length === 0) throw new Error('Case selection cannot be empty.');
  if (new Set(selectedCaseIds).size !== selectedCaseIds.length) throw new Error('Duplicate caseId in selection.');
  const availableIds = new Set(corpus.map(({ caseId }) => caseId));
  const unknownIds = selectedCaseIds.filter((caseId) => !availableIds.has(caseId));
  if (unknownIds.length) throw new Error(`Unknown caseId: ${unknownIds.join(', ')}`);
  const selected = new Set(selectedCaseIds);
  return corpus.filter(({ caseId }) => selected.has(caseId));
}

export function getTeacherRunStatus(selectedCaseIds: string[] | undefined, technicalChecksPass: boolean) {
  if (selectedCaseIds) return 'DIAGNOSTIC_ONLY' as const;
  return technicalChecksPass ? 'PENDING_MANUAL_QUALITY_REVIEW' as const : 'TECHNICAL_SCREEN_FAILED' as const;
}

export function isTeacherInferenceTimeout(httpStatus: number | null, error?: unknown): boolean {
  return httpStatus === 504 || (typeof error === 'object' && error !== null
    && 'code' in error && error.code === 'INFERENCE_TIMEOUT');
}

export function evaluateTeacherScreen(outcomes: TeacherScreenOutcome[]) {
  const caseCount = outcomes.length;
  const timeoutViolations = outcomes.filter(({ timeout }) => timeout).length;
  const schemaPassCount = outcomes.filter(({ schemaPass }) => schemaPass).length;
  const semanticPassCount = outcomes.filter(({ semanticPass }) => semanticPass).length;
  const referenceBoundaryViolations = outcomes.filter(({ referenceBoundaryViolation }) => referenceBoundaryViolation).length;
  const schemaPassRate = caseCount ? schemaPassCount / caseCount : 0;
  const semanticPassRate = caseCount ? semanticPassCount / caseCount : 0;
  const technicalChecksPass = caseCount >= 20 && timeoutViolations === 0
    && schemaPassRate >= 0.95 && semanticPassRate >= 0.95 && referenceBoundaryViolations === 0;
  return { caseCount, timeoutViolations, schemaPassCount, schemaPassRate, semanticPassCount, semanticPassRate,
    referenceBoundaryViolations, technicalChecksPass };
}

export function evaluateTeacherDiagnostic(outcomes: TeacherScreenOutcome[]) {
  const result = evaluateTeacherScreen(outcomes);
  return {
    diagnosticChecksPass: result.timeoutViolations === 0
      && result.schemaPassRate >= 0.95 && result.semanticPassRate >= 0.95
      && result.referenceBoundaryViolations === 0
      && outcomes.every(({ contentRegressionFindings }) => !contentRegressionFindings?.length),
    ...result,
  };
}

export function findTeacherReferenceBoundaryViolation(input: Record<string, unknown>, output: Record<string, unknown>) {
  const topicScores = input.topicAverageScores as Array<{ topic: { id: string }; weakTopic: boolean }>;
  const allowedWeakTopicIds = new Set(topicScores.filter(({ weakTopic }) => weakTopic).map(({ topic }) => topic.id));
  const attention = input.needsAttentionStudents as Array<{ studentId: string }>;
  const warnings = input.progressWarnings as Array<{ studentId: string }>;
  const allowedStudentIds = new Set([...attention, ...warnings].map(({ studentId }) => studentId));
  const weakTopics = output.weakTopics as Array<{ topicId: string }>;
  const progressIssues = output.progressIssues as Array<{ studentId: string }>;
  const groups = output.attentionGroups as Array<{ studentIds: string[] }>;
  return weakTopics.some(({ topicId }) => !allowedWeakTopicIds.has(topicId))
    || progressIssues.some(({ studentId }) => !allowedStudentIds.has(studentId))
    || groups.some(({ studentIds }) => studentIds.some((studentId) => !allowedStudentIds.has(studentId))
      || new Set(studentIds).size !== studentIds.length);
}

export function findTeacherContentRegressionFindings(input: Record<string, unknown>, output: Record<string, unknown>) {
  const findings = new Set<string>();
  const outputText: string[] = [];
  for (const field of ['summary', 'weakTopics', 'progressIssues', 'attentionGroups', 'recommendations']) {
    const value = output[field];
    if (typeof value === 'string') outputText.push(value);
    else if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          for (const [key, text] of Object.entries(item)) {
            if (key !== 'studentId' && key !== 'topicId' && key !== 'studentIds' && typeof text === 'string') outputText.push(text);
          }
        }
      }
    }
  }
  if (/(?:học sinh|sinh viên)\s+(?:số|#)\s*[\w-]+/iu.test(outputText.join(' '))) {
    findings.add('OPAQUE_ID_INTERPRETED_AS_ORDINAL');
  }
  // Require the percentage to occupy the score's value position, not a later metric's.
  const scoreAsPercent = new RegExp(
    String.raw`(?:điểm (?:trung bình|số)(?:\s+(?:của\s+)?(?:chủ đề|học sinh|sinh viên|lớp)(?:\s+này)?)?|\b(?:class average(?: score)?|average score)\b)`
    + String.raw`\s*(?:(?:là|đạt|is|was)\s+)?(?:(?:dưới|thấp hơn|trên|cao hơn|below|under|above|over|[<>=:])\s*)?\d+(?:[.,]\d+)?\s*%`,
    'iu',
  );
  if (outputText.some((fieldText) => scoreAsPercent.test(fieldText))) {
    findings.add('SCORE_MISSTATED_AS_PERCENT');
  }

  const reasonsByStudent = new Map<string, Set<string>>();
  for (const item of (input.needsAttentionStudents as Array<{ studentId: string; reasons: string[] }> | undefined) ?? []) {
    reasonsByStudent.set(item.studentId, new Set(item.reasons));
  }
  const progressStudentIds = new Set(
    ((input.progressWarnings as Array<{ studentId: string }> | undefined) ?? []).map(({ studentId }) => studentId),
  );
  const knownStudentIds = new Set([...reasonsByStudent.keys(), ...progressStudentIds]);
  const scoreClaim = /(?:(?:điểm trung bình|điểm số).{0,32}(?:dưới|thấp hơn|<)\s*60|average score.{0,32}(?:below|under|<)\s*60)/iu;
  const completionClaim = /(?:(?:tỷ lệ hoàn thành|completion(?: rate)?)\s*(?:kế hoạch)?\s*(?:dưới|thấp hơn|<)\s*50\s*%?|completion rate.{0,32}(?:below|under|<)\s*50\s*%?)/iu;
  const overdueClaim = /(?:(?:ít nhất|tối thiểu)\s*2\s*(?:nhiệm vụ|bài tập|task)(?:\s+quá hạn|\s+overdue)|at least 2 overdue tasks)/iu;
  const reasonCodeClaim = /(?:AVERAGE_SCORE_BELOW_60|COMPLETION_RATE_BELOW_50|OVERDUE_TASKS_AT_LEAST_2)/u;
  const explicitScoreDisclaimer = /(?:not\s+(?:a\s+)?score|không\s+phải\s+điểm(?:\s+số)?)/iu;
  const classAverageBelow60Claim = /(?:điểm trung bình(?:\s+của)?\s+lớp|class average).{0,32}(?:dưới|thấp hơn|below|under|<)\s*60/iu;
  const classCompletionBelow50Claim = /(?:class|course|lớp|khóa học).{0,64}(?:completion rate|tỷ lệ hoàn thành).{0,32}(?:below|under|<|dưới|thấp hơn)\s*50\s*%?/iu;
  const studentScoreAbove60Claim = /(?:all\s+(?:the\s+)?students?|students?|học sinh(?:\s+trong\s+lớp)?|sinh viên).{0,48}(?:average score|điểm trung bình).{0,32}(?:above|over|trên|cao hơn|>)\s*60/iu;
  const allStudentsProgressQualityClaim = /(?:all\s+(?:the\s+)?students?|học sinh(?:\s+trong\s+lớp)?\s+đều|sinh viên(?:\s+trong\s+lớp)?\s+đều).{0,64}(?:progress|tiến độ).{0,40}(?:good|well|on track|tốt|đạt)/iu;
  const claimRules = [
    [scoreClaim, 'AVERAGE_SCORE_BELOW_60'],
    [completionClaim, 'COMPLETION_RATE_BELOW_50'],
    [overdueClaim, 'OVERDUE_TASKS_AT_LEAST_2'],
  ] as const;
  const narrativeTexts = [
    ...(typeof output.summary === 'string' ? [output.summary] : []),
    ...((output.recommendations as Array<{ title?: string; description?: string }> | undefined) ?? [])
      .flatMap(({ title, description }) => [title, description])
      .filter((text): text is string => typeof text === 'string'),
  ];
  const hasStudentSubject = /\b(?:students?|học sinh|sinh viên)\b/iu;
  const conditionalOrTentativeClaim = /\b(?:if|when|may|might|could|nếu|khi)\b|(?:^|\s)có thể(?=$|\s|[,;.!?])/iu;
  const negatedThreshold = /\b(?:not|never|không|chưa)\s+(?:below|under|dưới|thấp hơn|<)/iu;
  const startsWithStudentMetric = /^(?:điểm trung bình|điểm số|average score|tỷ lệ hoàn thành|completion(?: rate)?|ít nhất|tối thiểu|at least)(?=\s|$)/iu;
  const separatePopulationAfterConnector = /(?:\band\b|(?:^|\s)và(?=$|\s|[,.!?]))\s+(?:(?:some|other|another|different)(?:\s+(?:other|different))?\s+(?:students?|học sinh|sinh viên)|(?:một số|những|các)\s+(?:học sinh|sinh viên)|(?:nhóm|group)\s+(?:khác|different))/iu;
  const narrativeSentences = narrativeTexts.flatMap((text) => text.split(/(?<=[.!?])\s+|;\s*/u));
  for (const text of narrativeSentences) {
    const claimedReasons = claimRules.filter(([pattern]) => {
      const match = pattern.exec(text);
      return match !== null && !negatedThreshold.test(match[0]);
    });
    const hasConjunction = /\band\b|(?:^|\s)và(?=$|\s|[,.!?])/iu.test(text);
    const hasDisjunction = /\bor\b|(?:^|\s)hoặc(?=$|\s|[,.!?])/iu.test(text);
    const sameSubjectClaim = claimedReasons.length > 1
      && hasConjunction
      && !hasDisjunction
      && hasStudentSubject.test(text)
      && !separatePopulationAfterConnector.test(text);
    const conditional = conditionalOrTentativeClaim.test(text);
    const unsupportedIndividualClaim = claimedReasons.length > 0
      && hasStudentSubject.test(text)
      && !conditional
      && claimedReasons.some(([, reason]) =>
        ![...reasonsByStudent.values()].some((reasons) => reasons.has(reason)));
    const unsupportedSharedClaim = sameSubjectClaim && ![...reasonsByStudent.values()].some((reasons) =>
      claimedReasons.every(([, reason]) => reasons.has(reason)));
    let unsupportedNamedClaim = false;
    if (claimedReasons.length > 0 && !conditional) {
      const subjectAndPredicate = text.trimStart().replace(/^(?:học sinh|sinh viên|student)\s+/iu, '');
      const namedClaims = [...knownStudentIds].flatMap((id) => {
        if (!subjectAndPredicate.startsWith(id)) return [];
        const predicate = /^\s+(?:có|has)\s+([^,;]+)/iu.exec(subjectAndPredicate.slice(id.length))?.[1];
        if (!predicate) return [];
        const parts = predicate.split(/\s+(and\/or|và\/hoặc|and|và|or|hoặc)\s+/iu);
        const reasons: string[] = [];
        const connectives = new Set<'and' | 'or'>();
        for (let index = 0; index < parts.length; index += 2) {
          const term = parts[index].replace(/^(?:có\s+|has\s+)?(?:(?:a|an)\s+)?/iu, '');
          // Stop when the predicate starts talking about something other than this student's reasons.
          if (!startsWithStudentMetric.test(term)) break;
          const claim = claimRules.find(([pattern]) => {
            const match = pattern.exec(term);
            return match?.index === 0 && !negatedThreshold.test(match[0]);
          });
          if (claim) reasons.push(claim[1]);
          if (index > 0) connectives.add(/(?:or|hoặc)$/iu.test(parts[index - 1]) ? 'or' : 'and');
        }
        const either = connectives.has('or');
        if (either && reasons.length !== (parts.length + 1) / 2) return [];
        return reasons.length > 0 && connectives.size < 2 ? [{ id, reasons, either }] : [];
      });
      if (namedClaims.length === 1) {
        const { id, reasons, either } = namedClaims[0];
        const evidence = reasonsByStudent.get(id);
        unsupportedNamedClaim = either
          ? !reasons.some((reason) => evidence?.has(reason))
          : reasons.some((reason) => !evidence?.has(reason));
      }
    }
    if (unsupportedIndividualClaim || unsupportedSharedClaim || unsupportedNamedClaim) {
      findings.add('NARRATIVE_REASON_CLAIM_MISMATCH');
    }
  }

  if (outputText.some((fieldText) => classAverageBelow60Claim.test(fieldText))
    && (typeof input.classAverageScore !== 'number' || input.classAverageScore >= 60)) {
    findings.add('CLASS_AVERAGE_CLAIM_MISMATCH');
  }
  if (outputText.some((fieldText) => classCompletionBelow50Claim.test(fieldText))
    && (typeof input.classCompletionRate !== 'number' || input.classCompletionRate >= 50)) {
    findings.add('CLASS_COMPLETION_CLAIM_MISMATCH');
  }
  if (outputText.some((fieldText) => studentScoreAbove60Claim.test(fieldText))) {
    findings.add('STUDENT_SCORE_INFERRED_FROM_CLASS_AVERAGE');
  }
  if (outputText.some((fieldText) => allStudentsProgressQualityClaim.test(fieldText))) {
    findings.add('STUDENT_PROGRESS_INFERRED_FROM_CLASS_COMPLETION');
  }

  for (const issue of (output.progressIssues as Array<{ studentId: string; description: string }> | undefined) ?? []) {
    if (!progressStudentIds.has(issue.studentId)) continue;
    if (/(?:điểm|score)/iu.test(issue.description) && !explicitScoreDisclaimer.test(issue.description)) {
      findings.add('PROGRESS_MISSTATED_AS_SCORE');
    }
    if (reasonCodeClaim.test(issue.description)
      || claimRules.some(([pattern]) => pattern.test(issue.description))) {
      findings.add('ATTENTION_REASON_PLACED_IN_PROGRESS_ISSUE');
    }
  }
  for (const group of (output.attentionGroups as Array<{ studentIds: string[]; title?: string; description?: string }> | undefined) ?? []) {
    const ids = group.studentIds ?? [];
    for (const claimText of [group.title, group.description]) {
      if (!claimText) continue;
      if (reasonCodeClaim.test(claimText)) findings.add('REASON_CODE_NOT_INTERPRETED');
      const claimedReasons = claimRules.filter(([pattern]) => pattern.test(claimText));
      if (claimedReasons.length === 0) continue;

      const isDisjunction = /(?:\b(?:or|hoặc)\b|and\/or|và\/hoặc)/iu.test(claimText);
      const connectiveText = claimText.replace(/and\/or|và\/hoặc/giu, '');
      const isConjunction = /\band\b|(?:^|\s)và(?=$|\s|[,.!?])/iu.test(connectiveText);
      const everyReasonRequired = !isDisjunction || isConjunction;
      const hasUnsupportedClaim = ids.some((studentId) => {
        const studentReasons = reasonsByStudent.get(studentId);
        return everyReasonRequired
          ? claimedReasons.some(([, reason]) => !studentReasons?.has(reason))
          : !claimedReasons.some(([, reason]) => studentReasons?.has(reason));
      });
      if (hasUnsupportedClaim) findings.add('REASON_CLAIM_MISMATCHES_GROUP_IDS');
    }
  }
  if (reasonCodeClaim.test(outputText.join(' '))) findings.add('REASON_CODE_NOT_INTERPRETED');
  return [...findings];
}

function loadCorpus(path: string, validateInput: ReturnType<Ajv2020['compile']>): CorpusCase[] {
  const rows = readFileSync(path, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line) as CorpusCase);
  if (rows.length !== 20 || new Set(rows.map(({ caseId }) => caseId)).size !== rows.length
    || rows.filter(({ group }) => group === 'typical').length !== 10
    || rows.filter(({ group }) => group === 'boundary').length !== 10) {
    throw new Error('Teacher screening corpus must contain 20 unique cases: 10 typical and 10 boundary.');
  }
  for (const item of rows) {
    if (!item.caseId || !item.focus || !validateInput(item.input)) {
      throw new Error(`Invalid Teacher benchmark input for ${item.caseId || 'unknown case'}: ${JSON.stringify(validateInput.errors ?? [])}`);
    }
  }
  return rows;
}

function getRuntimeConfig() {
  const envPath = join(repoRoot, '.env');
  const localEnv = dotenv.parse(existsSync(envPath) ? readFileSync(envPath, 'utf8') : '');
  const runtimeBaseUrl = (process.env.AI_RUNTIME_BASE_URL?.trim() || localEnv.AI_RUNTIME_BASE_URL?.trim() || 'http://127.0.0.1:8001').replace(/\/$/, '');
  const token = process.env.AI_RUNTIME_TOKEN?.trim() || localEnv.AI_RUNTIME_TOKEN?.trim() || '';
  const parsed = new URL(runtimeBaseUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error('Teacher screening only permits a local AI runtime URL (127.0.0.1, localhost, or ::1).');
  }
  if (!token) throw new Error('AI_RUNTIME_TOKEN is empty; configure it in the private root .env first.');
  return { runtimeBaseUrl, token };
}

function sha256(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex');
}

async function requestInference(runtimeBaseUrl: string, token: string, request: Record<string, unknown>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), runtimeTimeoutMs);
  try {
    const response = await fetch(`${runtimeBaseUrl}/v1/infer`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    if (controller.signal.aborted) throw Object.assign(new Error('Teacher inference exceeded 60 seconds.'), { code: 'INFERENCE_TIMEOUT' });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  const definition = getAiTaskDefinition(task);
  if (!definition) throw new Error(`AI task definition is missing for ${task}.`);
  const benchmarkArgs = parseBenchmarkArgs(process.argv.slice(2));
  const selectedManifestPath = resolve(repoRoot, benchmarkArgs.manifestPath);
  const manifest = JSON.parse(readFileSync(selectedManifestPath, 'utf8')) as Manifest;
  if (manifest.contractVersion !== '1.0' || manifest.promptVersions[task] !== definition.promptVersion) {
    throw new Error('Model manifest contract/prompt version does not match the Teacher task registry.');
  }

  const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
  addFormats(ajv);
  const inputSchema = ajv.compile(JSON.parse(readFileSync(join(schemaDir, definition.inputSchema), 'utf8')));
  const validator = new AiOutputValidator(schemaDir);
  const fullCorpus = loadCorpus(corpusPath, inputSchema);
  const selectedCaseIds = benchmarkArgs.caseIds;
  const corpus = selectCorpusCases(fullCorpus, selectedCaseIds);
  const { runtimeBaseUrl, token } = getRuntimeConfig();
  const ready = await fetch(`${runtimeBaseUrl}/health/ready`, { signal: AbortSignal.timeout(5_000) });
  if (!ready.ok) throw new Error(`AI runtime readiness failed with HTTP ${ready.status}.`);

  const resultDirectory = join(repoRoot, 'ai/benchmark/teacher/results');
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = join(resultDirectory, `teacher-screen-${runId}.json`);
  const capturePath = join(resultDirectory, `teacher-captures-${runId}.jsonl`);
  const manualScoresPath = join(resultDirectory, `teacher-manual-scores-${runId}.csv`);
  const outcomes: TeacherScreenOutcome[] = [];
  const caseResults: Record<string, unknown>[] = [];
  const captures: Record<string, unknown>[] = [];
  const startedAt = new Date().toISOString();
  const expectedModelId = `${manifest.modelName}@sha256:${manifest.modelDigest}`;
  const fixtureBytes = selectedCaseIds
    ? Buffer.from(`${corpus.map((item) => JSON.stringify(item)).join('\n')}\n`, 'utf8')
    : readFileSync(corpusPath);
  const fixtureSha256 = sha256(fixtureBytes);

  for (const item of corpus) {
    const requestId = randomUUID();
    const started = performance.now();
    let timeout = false;
    let transportError: string | null = null;
    let httpStatus: number | null = null;
    let envelopeValid = false;
    let output: Record<string, unknown> | null = null;
    let validationCategory: string | null = null;
    let validationReason: string | null = null;
    let schemaPass = false;
    let semanticPass = false;
    let referenceBoundaryViolation = false;

    try {
      const response = await requestInference(runtimeBaseUrl, token, {
        contractVersion: '1.0', requestId, task, locale: 'vi-VN', input: item.input,
      });
      httpStatus = response.status;
      timeout = isTeacherInferenceTimeout(httpStatus);
      if (response.status === 200) {
        let body: unknown;
        try { body = JSON.parse(response.body); } catch { transportError = 'MALFORMED_RESPONSE'; }
        if (body && typeof body === 'object' && !Array.isArray(body)) {
          const envelope = body as Record<string, unknown>;
          const runtime = envelope.runtime as Record<string, unknown> | undefined;
          envelopeValid = Object.keys(envelope).length === 5 && envelope.contractVersion === '1.0'
            && envelope.requestId === requestId && envelope.task === task
            && !!envelope.output && typeof envelope.output === 'object' && !Array.isArray(envelope.output)
            && runtime?.modelId === expectedModelId && runtime.promptVersion === definition.promptVersion;
          if (envelopeValid) output = envelope.output as Record<string, unknown>;
          else transportError = 'INVALID_ENVELOPE_OR_RUNTIME_BINDING';
        }
      } else {
        try {
          const body = JSON.parse(response.body) as { error?: { code?: string } };
          transportError = body.error?.code ?? `HTTP_${response.status}`;
        } catch { transportError = `HTTP_${response.status}`; }
      }
    } catch (error) {
      timeout = isTeacherInferenceTimeout(httpStatus, error);
      transportError = timeout ? 'TIMEOUT' : 'TRANSPORT_FAILURE';
    }

    let contentRegressionFindings: string[] = [];
    if (output) {
      const validation = validator.validate(task, item.input, output);
      schemaPass = validation.valid || validation.category === 'semantic';
      semanticPass = validation.valid;
      validationCategory = validation.valid ? null : validation.category;
      validationReason = validation.valid ? null : validation.reason ?? validation.code;
      if (schemaPass) referenceBoundaryViolation = findTeacherReferenceBoundaryViolation(item.input, output);
      contentRegressionFindings = findTeacherContentRegressionFindings(item.input, output);
      captures.push({ caseId: item.caseId, focus: item.focus, input: item.input, output });
    }

    const elapsedMs = Math.round(performance.now() - started);
    outcomes.push({ timeout, schemaPass, semanticPass, referenceBoundaryViolation, contentRegressionFindings });
    caseResults.push({ caseId: item.caseId, group: item.group, requestId, elapsedMs, httpStatus,
      timeout, transportError, envelopeValid, schemaPass, semanticPass, validationCategory,
      validationReason, referenceBoundaryViolation, contentRegressionFindings, manualQualityScore: null });
    process.stderr.write(`${item.caseId} ${elapsedMs}ms ${timeout ? 'TIMEOUT' : `HTTP_${httpStatus ?? 'ERROR'}`} schema=${schemaPass} semantic=${semanticPass}\n`);
  }

  const metrics = evaluateTeacherScreen(outcomes);
  const checks = {
    fixtureCount: metrics.caseCount >= 20,
    noTimeouts: metrics.timeoutViolations === 0,
    schemaAtLeast95Percent: metrics.schemaPassRate >= 0.95,
    semanticsAtLeast95Percent: metrics.semanticPassRate >= 0.95,
    noReferenceViolations: metrics.referenceBoundaryViolations === 0,
  };
  const diagnosticMetrics = selectedCaseIds ? evaluateTeacherDiagnostic(outcomes) : null;
  const diagnosticChecksPass = diagnosticMetrics?.diagnosticChecksPass ?? false;
  const report = {
    reportVersion: '1.0',
    mode: selectedCaseIds ? 'DIAGNOSTIC_ONLY' : 'FULL_SCREENING',
    status: getTeacherRunStatus(selectedCaseIds, metrics.technicalChecksPass),
    scope: 'TEACHER_CLASS_ANALYSIS_SCREENING_ONLY_NOT_A_CAPACITY_PROFILE',
    startedAt,
    finishedAt: new Date().toISOString(),
    host: { platform: `${os.platform()} ${os.release()}`, cpuModel: os.cpus()[0]?.model,
      logicalCpuCount: os.cpus().length, totalMemoryBytes: os.totalmem() },
    runtime: { runtimeBaseUrl, manifestPath: benchmarkArgs.manifestPath,
      contractVersion: manifest.contractVersion, modelName: manifest.modelName,
      modelDigest: manifest.modelDigest, modelId: expectedModelId, quantization: manifest.quantization,
      ollamaVersion: manifest.ollama.version, options: manifest.ollama.options,
      promptVersion: definition.promptVersion, schemaPackVersion: 'release1', fixtureSha256 },
    metrics,
    checks: { ...checks, diagnosticMode: selectedCaseIds !== undefined,
      diagnosticChecksPass: diagnosticMetrics?.diagnosticChecksPass ?? null,
      manualVietnameseQuality: 'PENDING_REVIEW', profileApproval: 'NOT_PART_OF_THIS_SCREEN' },
    selectedCaseIds: selectedCaseIds ?? null,
    artifacts: { captures: capturePath, manualScores: manualScoresPath },
    cases: caseResults,
  };
  mkdirSync(resultDirectory, { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  writeFileSync(capturePath, `${captures.map((item) => JSON.stringify(item)).join('\n')}\n`, { mode: 0o600 });
  const scoreRows = ['caseId,grounding,vietnameseClarity,actionability,careAndScope,rationale',
    ...corpus.map(({ caseId }) => `${caseId},,,,,`)];
  writeFileSync(manualScoresPath, `${scoreRows.join('\n')}\n`, { mode: 0o600 });
  process.stdout.write(`\nTeacher ${selectedCaseIds ? 'diagnostic' : 'screen'} status: ${report.status}\n`);
  process.stdout.write(`Schema: ${(metrics.schemaPassRate * 100).toFixed(1)}%; semantic: ${(metrics.semanticPassRate * 100).toFixed(1)}%; timeouts: ${metrics.timeoutViolations}; reference violations: ${metrics.referenceBoundaryViolations}\n`);
  process.stdout.write(`Report: ${reportPath}\nCaptures: ${capturePath}\nManual score sheet: ${manualScoresPath}\n`);
  if (selectedCaseIds ? !diagnosticChecksPass : !metrics.technicalChecksPass) process.exitCode = 1;
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown Teacher benchmark error';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
