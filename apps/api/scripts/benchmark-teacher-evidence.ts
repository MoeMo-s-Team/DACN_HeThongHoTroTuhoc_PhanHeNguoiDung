import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import dotenv from 'dotenv';
import { performance } from 'node:perf_hooks';
import { AiOutputValidator } from '../src/ai/ai-output.validator';
import { getAiTaskDefinition } from '../src/ai/ai-task.registry';
import {
  renderTeacherAnalysisResult,
  TeacherAnalysisAiInput,
  TeacherAnalysisCandidate,
} from '../src/teacher/teacher-analysis-evidence';
import { TeacherAnalysisResultDto } from '../src/teacher/teacher-analysis.dto';
import {
  adaptAndValidateTeacherCorpusCase,
  AdaptedTeacherStructuredCase,
  parseTeacherStructuredCorpus,
  TeacherStructuredCorpusCase,
} from './teacher-structured-corpus-adapter';

const repoRoot = resolve(__dirname, '../../..');
const task = 'TEACHER_CLASS_ANALYSIS' as const;
const promptVersion = 'tea-class-evidence-v3';
const schemaPackVersion = 'teacher-evidence1';
const corpusPath = join(repoRoot, 'ai/benchmark/teacher/teacher-class-analysis-cases-v2.jsonl');
const schemaDirectory = join(repoRoot, 'apps/api/src/ai/schemas/teacher-evidence1');
const runtimeSchemaDirectory = join(repoRoot, 'ai/app/schemas/teacher-evidence1');
const resultDirectory = join(repoRoot, 'ai/benchmark/teacher-structured/results');
const inputSchemaName = 'teacher-class-analysis.input.schema.json';
const runtimeTimeoutMs = 60_000;

type StructuredManifest = {
  contractVersion: string;
  modelName: string;
  modelDigest: string;
  quantization: string;
  ollama: { version: string; runtimeModel: string; options: Record<string, unknown> };
  promptVersions: Record<string, string>;
  taskSchemaPacks?: Record<string, string>;
};

type CaseOutcome = {
  timeout: boolean;
  schemaPass: boolean;
  semanticPass: boolean;
  referenceViolation: boolean;
  renderViolation: boolean;
};

export type StructuredBenchmarkOptions = {
  caseIds?: string[];
  manifestPath: string;
  prepareOnly: boolean;
};

export function parseStructuredBenchmarkArgs(args: string[]): StructuredBenchmarkOptions {
  if (args[0] === '--') args = args.slice(1);
  const caseIds: string[] = [];
  let manifestPath = 'deployment/model-manifest.teacher-structured-evidence-v3-candidate.json';
  let manifestProvided = false;
  let prepareOnly = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--prepare-only') {
      if (prepareOnly) throw new Error('--prepare-only may only be specified once.');
      prepareOnly = true;
    } else if (arg === '--case-id') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--case-id requires one or more case IDs.');
      caseIds.push(...value.split(',').map((id) => id.trim()).filter(Boolean));
      index += 1;
    } else if (arg === '--manifest') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--manifest requires a path.');
      if (manifestProvided) throw new Error('--manifest may only be specified once.');
      manifestPath = value;
      manifestProvided = true;
      index += 1;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (caseIds.length && new Set(caseIds).size !== caseIds.length) throw new Error('Duplicate case ID selection.');
  return { caseIds: caseIds.length ? caseIds : undefined, manifestPath, prepareOnly };
}

export function selectStructuredCases<T extends { caseId: string }>(cases: T[], caseIds?: string[]): T[] {
  if (!caseIds) return cases;
  if (!caseIds.length) throw new Error('Case ID selection cannot be empty.');
  if (new Set(caseIds).size !== caseIds.length) throw new Error('Duplicate case ID selection.');
  const available = new Set(cases.map(({ caseId }) => caseId));
  const unknown = caseIds.filter((caseId) => !available.has(caseId));
  if (unknown.length) throw new Error(`Unknown case ID: ${unknown.join(', ')}`);
  const selected = new Set(caseIds);
  return cases.filter(({ caseId }) => selected.has(caseId));
}

export function assertStructuredManifest(value: unknown): asserts value is StructuredManifest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Structured tuple manifest is invalid.');
  const manifest = value as Partial<StructuredManifest>;
  const definition = getAiTaskDefinition(task);
  if (!definition || definition.contractVersion !== '1.0'
    || definition.schemaPackVersion !== schemaPackVersion
    || definition.taskContractVersion !== 'structured-evidence-v1'
    || definition.promptVersion !== promptVersion
    || definition.inputSchema !== inputSchemaName
    || definition.outputSchema !== 'teacher-class-analysis.output.schema.json') {
    throw new Error('Registered Teacher task definition does not match this structured benchmark tuple.');
  }
  if (manifest.contractVersion !== '1.0'
    || typeof manifest.modelName !== 'string' || !manifest.modelName
    || typeof manifest.modelDigest !== 'string' || !/^[0-9a-f]{64}$/u.test(manifest.modelDigest)
    || typeof manifest.quantization !== 'string'
    || !manifest.ollama || typeof manifest.ollama !== 'object'
    || typeof manifest.ollama.version !== 'string'
    || typeof manifest.ollama.runtimeModel !== 'string'
    || !manifest.ollama.options || typeof manifest.ollama.options !== 'object'
    || manifest.promptVersions?.[task] !== definition.promptVersion
    || manifest.taskSchemaPacks?.[task] !== definition.schemaPackVersion) {
    throw new Error(`Manifest does not match the registered ${schemaPackVersion} / ${promptVersion} tuple.`);
  }
}

export function appendStructuredCaseCapture(path: string, capture: Record<string, unknown>): void {
  appendFileSync(path, `${JSON.stringify(capture)}\n`, { mode: 0o600 });
}

export function evaluateStructuredRun(outcomes: CaseOutcome[], selectedRun: boolean, prepareOnly = false) {
  const caseCount = outcomes.length;
  const timeoutViolations = outcomes.filter(({ timeout }) => timeout).length;
  const schemaPassCount = outcomes.filter(({ schemaPass }) => schemaPass).length;
  const semanticPassCount = outcomes.filter(({ semanticPass }) => semanticPass).length;
  const referenceViolations = outcomes.filter(({ referenceViolation }) => referenceViolation).length;
  const renderViolations = outcomes.filter(({ renderViolation }) => renderViolation).length;
  const schemaPassRate = caseCount ? schemaPassCount / caseCount : 0;
  const semanticPassRate = caseCount ? semanticPassCount / caseCount : 0;
  const thresholdsPass = caseCount === 20 && timeoutViolations === 0
    && schemaPassRate >= 0.95 && semanticPassRate >= 0.95
    && referenceViolations === 0 && renderViolations === 0;
  const status = prepareOnly ? 'PREPARED_ONLY' as const
    : selectedRun ? 'DIAGNOSTIC_ONLY' as const
      : thresholdsPass ? 'PENDING_MANUAL_QUALITY_REVIEW' as const : 'TECHNICAL_SCREEN_FAILED' as const;
  const diagnosticChecksPass = selectedRun && caseCount > 0 && outcomes.every(({ timeout, schemaPass, semanticPass,
    referenceViolation, renderViolation }) => !timeout && schemaPass && semanticPass && !referenceViolation && !renderViolation);
  return {
    status,
    thresholdsPass: !prepareOnly && !selectedRun && thresholdsPass,
    diagnosticChecksPass,
    metrics: {
      caseCount,
      timeoutViolations,
      schemaPassCount,
      schemaPassRate,
      semanticPassCount,
      semanticPassRate,
      referenceViolations,
      renderViolations,
    },
  };
}

export function assertRenderedTeacherAnalysisResult(
  input: TeacherAnalysisAiInput,
  candidate: TeacherAnalysisCandidate,
  renderedValue: unknown,
): asserts renderedValue is TeacherAnalysisResultDto {
  if (!isRecord(renderedValue) || !hasExactKeys(renderedValue, ['summary', 'weakTopics', 'progressIssues', 'attentionGroups', 'recommendations'])
    || typeof renderedValue.summary !== 'string' || !renderedValue.summary.trim()
    || !Array.isArray(renderedValue.weakTopics) || !Array.isArray(renderedValue.progressIssues)
    || !Array.isArray(renderedValue.attentionGroups) || !Array.isArray(renderedValue.recommendations)) {
    throw new Error('Rendered Teacher result has an invalid public response shape.');
  }

  const weakEvidence = input.evidenceCatalog.filter(({ kind }) => kind === 'WEAK_TOPIC');
  if (renderedValue.weakTopics.length !== weakEvidence.length) throw new Error('Rendered weak-topic section is incomplete.');
  for (let index = 0; index < weakEvidence.length; index += 1) {
    const evidence = weakEvidence[index];
    const item = renderedValue.weakTopics[index];
    const value = evidence.value as { topicName: string; averageScore: number };
    if (!isRecord(item) || !hasExactKeys(item, ['topicId', 'topicName', 'reason'])
      || item.topicId !== evidence.topicId || item.topicName !== value.topicName
      || typeof item.reason !== 'string' || !item.reason.trim()) {
      throw new Error('Rendered weak-topic row does not match backend evidence.');
    }
  }

  const progressEvidence = input.evidenceCatalog.filter(({ kind }) => kind === 'PROGRESS_WARNING');
  if (renderedValue.progressIssues.length !== progressEvidence.length) throw new Error('Rendered progress-warning section is incomplete.');
  for (let index = 0; index < progressEvidence.length; index += 1) {
    const evidence = progressEvidence[index];
    const item = renderedValue.progressIssues[index];
    if (!isRecord(item) || !hasExactKeys(item, ['studentId', 'description'])
      || item.studentId !== evidence.studentId || typeof item.description !== 'string' || !item.description.trim()) {
      throw new Error('Rendered progress-warning row does not match backend evidence.');
    }
  }

  const byEvidenceId = new Map(input.evidenceCatalog.map((item) => [item.evidenceId, item]));
  if (renderedValue.attentionGroups.length !== candidate.attentionGroups.length) {
    throw new Error('Rendered attention-group count differs from the validated candidate.');
  }
  const seenStudents = new Set<string>();
  for (let index = 0; index < candidate.attentionGroups.length; index += 1) {
    const group = candidate.attentionGroups[index];
    const row = renderedValue.attentionGroups[index];
    const groupEvidence = group.evidenceIds.map((id) => byEvidenceId.get(id));
    if (groupEvidence.some((item) => !item || item.scope !== 'student' || !item.studentId)) {
      throw new Error('Rendered attention group contains unknown or non-student evidence.');
    }
    const expectedStudents = [...new Set(groupEvidence.map((item) => item!.studentId!))].sort();
    const expectedReasons = new Set(group.reasonCodes);
    const reasonsByStudent = new Map<string, Set<string>>();
    for (const evidence of groupEvidence) {
      const reason = evidence!.kind === 'PROGRESS_WARNING' ? 'PROGRESS_WARNING'
        : evidence!.kind === 'ATTENTION_REASON' && typeof evidence!.value === 'string' ? evidence!.value : undefined;
      if (!reason || !expectedReasons.has(reason as typeof group.reasonCodes[number])) {
        throw new Error('Rendered attention group uses evidence outside its selected reasons.');
      }
      const reasons = reasonsByStudent.get(evidence!.studentId!) ?? new Set<string>();
      reasons.add(reason);
      reasonsByStudent.set(evidence!.studentId!, reasons);
    }
    if ([...reasonsByStudent.values()].some((reasons) => reasons.size !== expectedReasons.size
      || [...expectedReasons].some((reason) => !reasons.has(reason)))) {
      throw new Error('Rendered attention group has a student without every selected reason.');
    }
    if (!isRecord(row) || !hasExactKeys(row, ['title', 'studentIds', 'description'])
      || typeof row.title !== 'string' || !row.title.trim()
      || typeof row.description !== 'string' || !row.description.trim()
      || !Array.isArray(row.studentIds) || JSON.stringify(row.studentIds) !== JSON.stringify(expectedStudents)) {
      throw new Error('Rendered attention-group members do not match validated evidence.');
    }
    for (const studentId of expectedStudents) {
      if (seenStudents.has(studentId)) throw new Error('Rendered student appears in multiple attention groups.');
      seenStudents.add(studentId);
    }
  }

  if (renderedValue.recommendations.length !== candidate.recommendations.length) {
    throw new Error('Rendered recommendation count differs from the validated candidate.');
  }
  for (const row of renderedValue.recommendations) {
    if (!isRecord(row) || !hasExactKeys(row, ['title', 'description'])
      || typeof row.title !== 'string' || !row.title.trim()
      || typeof row.description !== 'string' || !row.description.trim()) {
      throw new Error('Rendered recommendation has an invalid public response shape.');
    }
    const text = `${row.title} ${row.description}`;
    if (input.evidenceCatalog.some(({ evidenceId }) => text.includes(evidenceId))) {
      throw new Error('Rendered recommendation leaks an internal evidence reference.');
    }
  }
  const renderedText = [
    renderedValue.summary,
    ...renderedValue.weakTopics.flatMap((item: Record<string, unknown>) => [item.topicName, item.reason]),
    ...renderedValue.progressIssues.map((item: Record<string, unknown>) => item.description),
    ...renderedValue.attentionGroups.flatMap((item: Record<string, unknown>) => [item.title, item.description]),
    ...renderedValue.recommendations.flatMap((item: Record<string, unknown>) => [item.title, item.description]),
  ].filter((text): text is string => typeof text === 'string');
  if (input.evidenceCatalog.some(({ evidenceId }) => renderedText.some((text) => text.includes(evidenceId)))) {
    throw new Error('Rendered Teacher text leaks an internal evidence reference.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: string[]): boolean {
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
}

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function verifyRuntimeSchemaParity(): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const name of ['teacher-class-analysis.input.schema.json', 'teacher-class-analysis.output.schema.json']) {
    const apiSchema = readFileSync(join(schemaDirectory, name));
    const runtimeSchema = readFileSync(join(runtimeSchemaDirectory, name));
    const apiHash = sha256(apiSchema);
    if (apiHash !== sha256(runtimeSchema)) throw new Error(`NestJS/runtime schema mismatch: ${name}.`);
    hashes[name] = apiHash;
  }
  return hashes;
}

function loadAdaptedCorpus(
  sourceInputValidator: ReturnType<Ajv2020['compile']>,
  structuredInputValidator: ReturnType<Ajv2020['compile']>,
): {
  source: TeacherStructuredCorpusCase[];
  adapted: AdaptedTeacherStructuredCase[];
} {
  const source = parseTeacherStructuredCorpus(readFileSync(corpusPath, 'utf8'));
  const adapted = source.map((item) => adaptAndValidateTeacherCorpusCase(
    item,
    (value) => sourceInputValidator(value) as boolean,
    (value) => structuredInputValidator(value) as boolean,
  ));
  return { source, adapted };
}

function getLocalRuntimeConfig(): { runtimeBaseUrl: string; token: string } {
  const envPath = join(repoRoot, '.env');
  const localEnv = dotenv.parse(existsSync(envPath) ? readFileSync(envPath, 'utf8') : '');
  const runtimeBaseUrl = (process.env.AI_RUNTIME_BASE_URL?.trim() || localEnv.AI_RUNTIME_BASE_URL?.trim()
    || 'http://127.0.0.1:8001').replace(/\/$/u, '');
  const token = process.env.AI_RUNTIME_TOKEN?.trim() || localEnv.AI_RUNTIME_TOKEN?.trim() || '';
  const parsed = new URL(runtimeBaseUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error('Structured Teacher benchmark only permits a local runtime URL.');
  }
  if (!token) throw new Error('AI_RUNTIME_TOKEN is empty; configure it in the private root .env.');
  return { runtimeBaseUrl, token };
}

async function postInference(runtimeBaseUrl: string, token: string, request: Record<string, unknown>) {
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

function isTimeout(status: number | null, error: unknown): boolean {
  return status === 504 || (typeof error === 'object' && error !== null && 'code' in error
    && (error as { code?: unknown }).code === 'INFERENCE_TIMEOUT');
}

export function findCandidateReferenceViolations(input: TeacherAnalysisAiInput, candidate: TeacherAnalysisCandidate): string[] {
  const violations = new Set<string>();
  const byId = new Map(input.evidenceCatalog.map((item) => [item.evidenceId, item]));
  const refs = [...candidate.highlights, ...candidate.attentionGroups.flatMap(({ evidenceIds }) => evidenceIds),
    ...candidate.recommendations.flatMap(({ evidenceIds }) => evidenceIds)];
  if (refs.some((id) => !byId.has(id))) violations.add('UNKNOWN_EVIDENCE_ID');

  const groupedStudents = new Set<string>();
  for (const group of candidate.attentionGroups) {
    const expected = new Set(group.reasonCodes);
    const reasonsByStudent = new Map<string, Set<string>>();
    for (const id of group.evidenceIds) {
      const evidence = byId.get(id);
      if (!evidence || evidence.scope !== 'student' || !evidence.studentId) {
        violations.add('ATTENTION_GROUP_SCOPE');
        continue;
      }
      const reason = evidence.kind === 'PROGRESS_WARNING' ? 'PROGRESS_WARNING'
        : evidence.kind === 'ATTENTION_REASON' && typeof evidence.value === 'string' ? evidence.value : undefined;
      if (!reason || !expected.has(reason as typeof group.reasonCodes[number])) {
        violations.add('ATTENTION_GROUP_REASON_OWNERSHIP');
        continue;
      }
      const reasons = reasonsByStudent.get(evidence.studentId) ?? new Set<string>();
      reasons.add(reason);
      reasonsByStudent.set(evidence.studentId, reasons);
    }
    if ([...reasonsByStudent.values()].some((reasons) => reasons.size !== expected.size
      || [...expected].some((reason) => !reasons.has(reason)))) violations.add('INCOMPLETE_GROUP_REASON_SET');
    for (const studentId of reasonsByStudent.keys()) {
      if (groupedStudents.has(studentId)) violations.add('DUPLICATE_GROUP_MEMBERSHIP');
      groupedStudents.add(studentId);
    }
  }

  for (const item of candidate.recommendations) {
    const evidence = item.evidenceIds.map((id) => byId.get(id)).filter((value) => value !== undefined);
    const compatible = item.action === 'REVIEW_WEAK_TOPIC'
      ? evidence.every((entry) => entry!.scope === 'topic' && entry!.kind === 'WEAK_TOPIC')
      : item.action === 'REVIEW_CLASS_PROGRESS'
        ? evidence.every((entry) => entry!.scope === 'class' && (
          entry!.kind === 'CLASS_COMPLETION' ? typeof entry!.value === 'number' && entry!.value < 100
            : entry!.kind === 'OVERDUE_TASK_COUNT' ? typeof entry!.value === 'number' && entry!.value > 0 : false
        ))
        : item.action === 'FOLLOW_UP_STUDENT_PROGRESS'
          ? evidence.every((entry) => entry!.scope === 'student' && entry!.kind === 'PROGRESS_WARNING')
          : item.action === 'FOLLOW_UP_ATTENTION_REASON'
            ? evidence.every((entry) => entry!.scope === 'student' && entry!.kind === 'ATTENTION_REASON')
              && new Set(evidence.map((entry) => entry!.value)).size === 1
            : item.action === 'CHECK_CLASS_NEEDS'
              ? evidence.length === 1 && evidence[0]!.scope === 'class' && evidence[0]!.kind === 'CLASS_CONTEXT'
              : false;
    if (!compatible) violations.add('RECOMMENDATION_EVIDENCE_COMPATIBILITY');
  }
  return [...violations];
}

function csvCell(value: string): string {
  return `"${value.replace(/"/gu, '""')}"`;
}

async function run(): Promise<void> {
  const args = parseStructuredBenchmarkArgs(process.argv.slice(2));
  const manifestPath = resolve(repoRoot, args.manifestPath);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown;
  assertStructuredManifest(manifest);
  const schemaHashes = verifyRuntimeSchemaParity();
  const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
  addFormats(ajv);
  const sourceInputSchema = JSON.parse(readFileSync(
    join(repoRoot, 'apps/api/src/ai/schemas/release1/teacher-class-analysis.input.schema.json'), 'utf8'));
  const structuredInputSchema = JSON.parse(readFileSync(join(schemaDirectory, inputSchemaName), 'utf8'));
  const sourceInputValidator = ajv.compile(sourceInputSchema);
  const structuredInputValidator = ajv.compile(structuredInputSchema);
  const validator = new AiOutputValidator(
    join(repoRoot, 'apps/api/src/ai/schemas/release1'),
    schemaDirectory,
  );
  const { source, adapted } = loadAdaptedCorpus(sourceInputValidator, structuredInputValidator);
  const cases = selectStructuredCases(adapted, args.caseIds);
  const runId = new Date().toISOString().replace(/[:.]/gu, '-');
  const reportPath = join(resultDirectory, `teacher-evidence-report-${runId}.json`);
  const capturePath = join(resultDirectory, `teacher-evidence-captures-${runId}.jsonl`);
  const manualReviewPath = join(resultDirectory, `teacher-evidence-manual-review-${runId}.csv`);
  mkdirSync(resultDirectory, { recursive: true });
  writeFileSync(capturePath, '', { mode: 0o600 });
  const startedAt = new Date().toISOString();
  const outcomes: CaseOutcome[] = [];
  const caseReports: Record<string, unknown>[] = [];
  let runtimeBaseUrl: string | null = null;
  let expectedModelId: string | null = null;

  if (args.prepareOnly) {
    for (const item of cases) {
      const capture = {
        caseId: item.caseId,
        group: item.group,
        focus: item.focus,
        input: item.input,
        candidate: null,
        renderedResult: null,
        mode: 'PREPARED_ONLY',
      };
      appendStructuredCaseCapture(capturePath, capture);
      caseReports.push({ caseId: item.caseId, group: item.group, inputSchemaPass: true, mode: 'PREPARED_ONLY' });
    }
  } else {
    const runtime = getLocalRuntimeConfig();
    runtimeBaseUrl = runtime.runtimeBaseUrl;
    expectedModelId = `${manifest.modelName}@sha256:${manifest.modelDigest}`;
    let ready: Response;
    try {
      ready = await fetch(`${runtime.runtimeBaseUrl}/health/ready`, { signal: AbortSignal.timeout(5_000) });
    } catch {
      throw new Error(`Cannot reach the structured Teacher runtime at ${runtime.runtimeBaseUrl}/health/ready. Start the matching local FastAPI runtime and check AI_RUNTIME_BASE_URL.`);
    }
    if (!ready.ok) throw new Error(`Structured Teacher runtime readiness failed with HTTP ${ready.status}.`);

    for (const item of cases) {
      const requestId = randomUUID();
      const inferenceRequest = {
        contractVersion: '1.0', requestId, task, locale: 'vi-VN', input: item.input,
      };
      const requestPayloadBytes = Buffer.byteLength(JSON.stringify(inferenceRequest), 'utf8');
      const started = performance.now();
      let status: number | null = null;
      let timeout = false;
      let transportError: string | null = null;
      let envelopeValid = false;
      let candidate: Record<string, unknown> | null = null;
      let validationCategory: string | null = null;
      let validationIssues: unknown[] = [];
      let schemaPass = false;
      let semanticPass = false;
      let referenceViolations: string[] = [];
      let renderedResult: TeacherAnalysisResultDto | null = null;
      let renderError: string | null = null;

      try {
        const response = await postInference(runtime.runtimeBaseUrl, runtime.token, inferenceRequest);
        status = response.status;
        timeout = isTimeout(status, null);
        if (response.status !== 200) {
          try {
            const errorBody = JSON.parse(response.body) as { error?: { code?: unknown } };
            transportError = typeof errorBody.error?.code === 'string' ? errorBody.error.code : `HTTP_${response.status}`;
          } catch {
            transportError = `HTTP_${response.status}`;
          }
        } else {
          let body: unknown;
          try { body = JSON.parse(response.body); } catch { transportError = 'MALFORMED_RESPONSE'; }
          if (isRecord(body)) {
            const runtimeInfo = isRecord(body.runtime) ? body.runtime : null;
            envelopeValid = Object.keys(body).length === 5 && body.contractVersion === '1.0'
              && body.requestId === requestId && body.task === task
              && isRecord(body.output)
              && runtimeInfo?.modelId === expectedModelId && runtimeInfo.promptVersion === promptVersion;
            if (isRecord(body.output)) candidate = body.output;
            if (!envelopeValid) transportError = 'INVALID_ENVELOPE_OR_RUNTIME_BINDING';
          }
        }
      } catch (error) {
        timeout = isTimeout(status, error);
        transportError = timeout ? 'TIMEOUT' : 'TRANSPORT_FAILURE';
      }

      if (candidate && envelopeValid) {
        const result = validator.validate(task, item.input, candidate);
        schemaPass = result.valid || result.category === 'semantic';
        semanticPass = result.valid;
        validationCategory = result.valid ? null : result.category;
        validationIssues = result.valid ? [] : result.issues;
        if (schemaPass) {
          const typedCandidate = candidate as unknown as TeacherAnalysisCandidate;
          referenceViolations = findCandidateReferenceViolations(item.input, typedCandidate);
          if (result.valid && referenceViolations.length === 0) {
            try {
              renderedResult = renderTeacherAnalysisResult(item.input, typedCandidate);
              assertRenderedTeacherAnalysisResult(item.input, typedCandidate, renderedResult);
            } catch (error) {
              renderError = error instanceof Error ? error.message : 'RENDER_VALIDATION_FAILED';
              renderedResult = null;
            }
          }
        } else if (!result.valid) {
          validationCategory = result.category;
          validationIssues = result.issues;
        }
      }

      const elapsedMs = Math.round(performance.now() - started);
      const renderViolation = renderError !== null;
      const referenceViolation = referenceViolations.length > 0;
      const transport = { status, timeout, error: transportError };
      appendStructuredCaseCapture(capturePath, {
        caseId: item.caseId,
        group: item.group,
        focus: item.focus,
        requestId,
        input: item.input,
        transport,
        elapsedMs,
        requestPayloadBytes,
        candidate,
        validation: { schemaPass, semanticPass, category: validationCategory, issues: validationIssues },
        referenceViolations,
        renderError,
        renderedResult,
      });
      outcomes.push({ timeout, schemaPass, semanticPass, referenceViolation, renderViolation });
      caseReports.push({ caseId: item.caseId, group: item.group, requestId, elapsedMs, requestPayloadBytes, ...transport,
        envelopeValid, schemaPass, semanticPass, validationCategory, validationIssues,
        referenceViolations, renderViolation, manualContentReview: 'PENDING' });
      process.stderr.write(`${item.caseId} ${elapsedMs}ms ${timeout ? 'TIMEOUT' : `HTTP_${status ?? 'ERROR'}`} schema=${schemaPass} semantics=${semanticPass} refs=${referenceViolations.length} rendered=${renderedResult !== null && !renderViolation}\n`);
    }
  }

  const evaluated = evaluateStructuredRun(outcomes, args.caseIds !== undefined, args.prepareOnly);
  const startedFromFullCorpus = args.caseIds === undefined;
  const report = {
    reportVersion: '1.0',
    tuple: { task, schemaPackVersion, taskContractVersion: 'structured-evidence-v1', promptVersion },
    mode: args.prepareOnly ? 'PREPARE_ONLY' : startedFromFullCorpus ? 'FULL_SCREENING' : 'DIAGNOSTIC_ONLY',
    status: evaluated.status,
    scope: 'SYNTHETIC_TEACHER_STRUCTURED_EVIDENCE_BENCHMARK_NOT_CAPACITY_CERTIFICATION',
    startedAt,
    finishedAt: new Date().toISOString(),
    host: { platform: `${os.platform()} ${os.release()}`, cpuModel: os.cpus()[0]?.model,
      logicalCpuCount: os.cpus().length, totalMemoryBytes: os.totalmem() },
    runtime: { runtimeBaseUrl, manifestPath: args.manifestPath, contractVersion: manifest.contractVersion,
      modelName: manifest.modelName, modelDigest: manifest.modelDigest, modelId: expectedModelId,
      quantization: manifest.quantization, options: manifest.ollama.options, promptVersion, schemaPackVersion,
      schemaSha256: schemaHashes, corpusSha256: sha256(readFileSync(corpusPath)) },
    counts: { totalCorpusCases: source.length, selectedCases: cases.length,
      typical: source.filter(({ group }) => group === 'typical').length,
      boundary: source.filter(({ group }) => group === 'boundary').length },
    metrics: evaluated.metrics,
    checks: {
      fullCorpusRequired: args.caseIds === undefined,
      twentyCases: args.prepareOnly ? null : evaluated.metrics.caseCount === 20,
      typicalAndBoundarySplit: args.prepareOnly ? null : source.length === 20
        && source.filter(({ group }) => group === 'typical').length === 10
        && source.filter(({ group }) => group === 'boundary').length === 10,
      noTimeouts: args.prepareOnly ? null : evaluated.metrics.timeoutViolations === 0,
      outputSchemaAtLeast95Percent: args.prepareOnly ? null : evaluated.metrics.schemaPassRate >= 0.95,
      semanticAtLeast95Percent: args.prepareOnly ? null : evaluated.metrics.semanticPassRate >= 0.95,
      noReferenceViolations: args.prepareOnly ? null : evaluated.metrics.referenceViolations === 0,
      noRenderViolations: args.prepareOnly ? null : evaluated.metrics.renderViolations === 0,
      manualVietnameseReview: 'PENDING',
      diagnosticChecksPass: args.prepareOnly ? null : evaluated.diagnosticChecksPass,
      capacityApproval: 'NOT_PART_OF_THIS_RUN',
      applicationDispatch: 'UNCHANGED_FAIL_CLOSED',
    },
    selectedCaseIds: args.caseIds ?? null,
    artifacts: { captures: capturePath, manualReview: manualReviewPath },
    cases: caseReports,
  };
  const manualRows = [
    ['caseId', 'relevance_1to5', 'groundedness_1to5', 'actionability_1to5', 'vietnameseClarity_1to5', 'boundaryAndProhibitedInference_1to5', 'hardFailure', 'rationale'],
    ...cases.map(({ caseId }) => [caseId, '', '', '', '', '', '', '']),
  ].map((row) => row.map(csvCell).join(','));
  writeFileSync(manualReviewPath, `${manualRows.join('\n')}\n`, { mode: 0o600 });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(`Structured Teacher benchmark: ${evaluated.status}\n`);
  process.stdout.write(`Cases: ${cases.length}; schema=${(evaluated.metrics.schemaPassRate * 100).toFixed(1)}%; semantics=${(evaluated.metrics.semanticPassRate * 100).toFixed(1)}%; timeouts=${evaluated.metrics.timeoutViolations}; reference=${evaluated.metrics.referenceViolations}; render=${evaluated.metrics.renderViolations}\n`);
  process.stdout.write(`Report: ${reportPath}\nCaptures: ${capturePath}\nManual review: ${manualReviewPath}\n`);
  if (!args.prepareOnly && (evaluated.status === 'TECHNICAL_SCREEN_FAILED'
    || (args.caseIds !== undefined && !evaluated.diagnosticChecksPass))) process.exitCode = 1;
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown structured Teacher benchmark error';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

