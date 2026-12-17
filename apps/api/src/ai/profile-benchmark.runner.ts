import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { Prisma } from '@prisma/client';
import { AI_TASK_KEYS, AiTaskKey, getAiTaskDefinition } from './ai-task.registry';
import { AiOutputValidation, AiOutputValidator } from './ai-output.validator';
import { renderTeacherAnalysisResult, TeacherAnalysisCandidate, TeacherAnalysisAiInput } from '../teacher/teacher-analysis-evidence';
import { assertRenderedTeacherAnalysisResult, findCandidateReferenceViolations } from '../../scripts/benchmark-teacher-evidence';
import { projectAdminIssueGroups } from '../admin/admin-feedback-analysis';
import { readAnalysisContext } from '../admin/admin-analysis-context';
import { ProfileBenchmarkFixture } from './profile-benchmark.fixtures';

const repoRoot = resolve(__dirname, '../../../..');
const releaseSchemaDirectory = join(__dirname, 'schemas', 'release1');
const taskSet = new Set<string>(AI_TASK_KEYS);
const fullCaseCount = AI_TASK_KEYS.length * 20;

type ProfileManifest = {
  contractVersion: string;
  modelName: string;
  modelDigest: string;
  quantization: string;
  ollama: { version: string; runtimeModel: string; options: Record<string, unknown> };
  promptVersions: Record<string, string>;
  taskSchemaPacks: Record<string, string>;
};

export type ProfileBenchmarkArgs = {
  prepareOnly: boolean;
  manifestPath: string;
  task?: AiTaskKey;
  caseIds?: string[];
  runtimeContainer?: string;
  ollamaContainer?: string;
};

export type ProfileSelectionStatus = 'PREPARED_ONLY' | 'DIAGNOSTIC_ONLY' | 'FULL_SCREEN';

export type ProfileBenchmarkSelection = {
  status: ProfileSelectionStatus;
  fixtures: ProfileBenchmarkFixture[];
};

export type ProfileCaseOutcome = {
  caseId: string;
  timeout: boolean;
  envelopePass: boolean;
  protocolViolation: boolean;
  schemaPass: boolean;
  semanticPass: boolean;
  referenceViolation: boolean;
  renderViolation: boolean;
  transportError: string | null;
  validation: AiOutputValidation | null;
  candidate: Record<string, unknown> | null;
  renderedResult: unknown | null;
};

export type ProfileTaskSummary = {
  caseCount: number;
  timeoutViolations: number;
  protocolViolations: number;
  schemaPassCount: number;
  schemaPassRate: number;
  semanticPassCount: number;
  semanticPassRate: number;
  referenceViolations: number;
  renderViolations: number;
};

export type ProfileRunSummary = {
  status: 'PREPARED_ONLY' | 'DIAGNOSTIC_ONLY' | 'PENDING_MANUAL_QUALITY_REVIEW' | 'TECHNICAL_FAIL';
  diagnosticChecksPass: boolean | null;
  metrics: {
    caseCount: number;
    timeoutViolations: number;
    protocolViolations: number;
    referenceViolations: number;
    renderViolations: number;
  };
  tasks: Record<AiTaskKey, ProfileTaskSummary> | Partial<Record<AiTaskKey, ProfileTaskSummary>>;
};

export function parseProfileBenchmarkArgs(args: string[]): ProfileBenchmarkArgs {
  const values = args[0] === '--' ? args.slice(1) : args;
  let prepareOnly = false;
  let manifestPath = 'deployment/model-manifest.teacher-structured-evidence-v3-candidate.json';
  let task: AiTaskKey | undefined;
  let runtimeContainer: string | undefined;
  let ollamaContainer: string | undefined;
  const caseIds: string[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < values.length; index += 1) {
    const option = values[index];
    if (option === '--prepare-only') {
      if (prepareOnly) throw new Error('--prepare-only may only be specified once.');
      prepareOnly = true;
      continue;
    }
    if (!['--manifest', '--task', '--case-id', '--runtime-container', '--ollama-container'].includes(option)) {
      throw new Error(`Unknown benchmark argument: ${option}`);
    }
    const value = values[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`${option} requires a value.`);
    if (option !== '--case-id' && seen.has(option)) throw new Error(`Duplicate ${option} argument.`);
    seen.add(option);
    if (option === '--manifest') manifestPath = value;
    if (option === '--task') {
      if (!taskSet.has(value)) throw new Error(`Unknown AI task: ${value}`);
      task = value as AiTaskKey;
    }
    if (option === '--runtime-container') runtimeContainer = value;
    if (option === '--ollama-container') ollamaContainer = value;
    if (option === '--case-id') caseIds.push(...value.split(',').map((id) => id.trim()).filter(Boolean));
    index += 1;
  }

  if (new Set(caseIds).size !== caseIds.length) throw new Error('Duplicate --case-id selection.');
  if ((runtimeContainer && !ollamaContainer) || (!runtimeContainer && ollamaContainer)) {
    throw new Error('--runtime-container and --ollama-container must be specified together.');
  }
  return { prepareOnly, manifestPath, task, caseIds: caseIds.length ? caseIds : undefined, runtimeContainer, ollamaContainer };
}

export function selectProfileBenchmarkRun(
  fixtures: ProfileBenchmarkFixture[],
  args: ProfileBenchmarkArgs,
): ProfileBenchmarkSelection {
  const knownIds = new Set(fixtures.map(({ caseId }) => caseId));
  if (knownIds.size !== fixtures.length) throw new Error('Profile benchmark fixture IDs must be unique.');
  const unknown = (args.caseIds ?? []).filter((caseId) => !knownIds.has(caseId));
  if (unknown.length) throw new Error(`Unknown benchmark case ID: ${unknown.join(', ')}.`);

  const requested = args.caseIds ? new Set(args.caseIds) : undefined;
  const selected = fixtures.filter(({ task, caseId }) => (!args.task || task === args.task)
    && (!requested || requested.has(caseId)));
  if (!selected.length) throw new Error('Benchmark selection is empty.');
  if (args.caseIds && selected.length !== args.caseIds.length) {
    throw new Error('--case-id selection contains cases outside the selected task.');
  }
  const full = !args.task && !args.caseIds && selected.length === fullCaseCount;
  return { status: args.prepareOnly ? 'PREPARED_ONLY' : full ? 'FULL_SCREEN' : 'DIAGNOSTIC_ONLY', fixtures: selected };
}

export function assertProfileManifest(value: unknown): asserts value is ProfileManifest {
  if (!isRecord(value) || value.contractVersion !== '1.0'
    || typeof value.modelName !== 'string' || !value.modelName
    || typeof value.modelDigest !== 'string' || !/^[a-f0-9]{64}$/u.test(value.modelDigest)
    || typeof value.quantization !== 'string' || !isRecord(value.ollama)
    || typeof value.ollama.version !== 'string' || typeof value.ollama.runtimeModel !== 'string'
    || !isRecord(value.ollama.options) || !isRecord(value.promptVersions) || !isRecord(value.taskSchemaPacks)) {
    throw new Error('Candidate profile manifest is invalid.');
  }
  const promptKeys = Object.keys(value.promptVersions).sort();
  const schemaKeys = Object.keys(value.taskSchemaPacks).sort();
  if (JSON.stringify(promptKeys) !== JSON.stringify([...AI_TASK_KEYS].sort())
    || JSON.stringify(schemaKeys) !== JSON.stringify([...AI_TASK_KEYS].sort())) {
    throw new Error('Candidate profile manifest must register exactly the six AI tasks.');
  }
  for (const task of AI_TASK_KEYS) {
    const definition = getAiTaskDefinition(task)!;
    if (value.promptVersions[task] !== definition.promptVersion
      || value.taskSchemaPacks[task] !== definition.schemaPackVersion) {
      throw new Error(`Candidate manifest tuple mismatch for ${task}.`);
    }
  }
}

export function validateProfileFixtureInputs(fixtures: ProfileBenchmarkFixture[]): void {
  const ajv = createAjv();
  const validators = new Map<AiTaskKey, ReturnType<Ajv2020['compile']>>();
  const envelopeName = 'inference-success-envelope.schema.json';
  assertProfileSchemaBytesMatch('STUDENT_LEARNING_ANALYSIS', envelopeName,
    readFileSync(join(repoRoot, 'apps/api/src/ai/schemas/release1', envelopeName)),
    readFileSync(join(repoRoot, 'ai/app/schemas/release1', envelopeName)));
  for (const task of AI_TASK_KEYS) {
    const definition = getAiTaskDefinition(task)!;
    for (const schemaName of [definition.inputSchema, definition.outputSchema]) {
      assertProfileSchemaBytesMatch(task, schemaName,
        readFileSync(join(repoRoot, 'apps/api/src/ai/schemas', definition.schemaPackVersion, schemaName)),
        readFileSync(join(repoRoot, 'ai/app/schemas', definition.schemaPackVersion, schemaName)));
    }
    const schemaPath = join(repoRoot, 'apps/api/src/ai/schemas', definition.schemaPackVersion, definition.inputSchema);
    validators.set(task, ajv.compile(JSON.parse(readFileSync(schemaPath, 'utf8'))));
  }
  for (const fixture of fixtures) {
    const validate = validators.get(fixture.task)!;
    if (!validate(fixture.input)) {
      throw new Error(`Input schema failed for ${fixture.caseId}: ${JSON.stringify(validate.errors ?? [])}`);
    }
  }
}

export function assertProfileSchemaBytesMatch(task: AiTaskKey, schemaName: string, apiSchema: Buffer, runtimeSchema: Buffer): void {
  if (!apiSchema.equals(runtimeSchema)) {
    throw new Error(`NestJS/runtime schema mismatch for ${task}: ${schemaName}.`);
  }
}

export function evaluateProfileCase(args: {
  fixture: ProfileBenchmarkFixture;
  requestId: string;
  expectedModelId: string;
  response: unknown;
  validator: AiOutputValidator;
  timeout?: boolean;
  transportError?: string;
}): ProfileCaseOutcome {
  const empty: ProfileCaseOutcome = {
    caseId: args.fixture.caseId,
    timeout: args.timeout ?? false,
    envelopePass: false,
    protocolViolation: false,
    schemaPass: false,
    semanticPass: false,
    referenceViolation: false,
    renderViolation: false,
    transportError: args.transportError ?? null,
    validation: null,
    candidate: null,
    renderedResult: null,
  };
  if (args.transportError || args.response == null) return empty;

  const envelopeValid = compileSuccessEnvelope()(args.response);
  if (!envelopeValid || !isRecord(args.response)) return { ...empty, protocolViolation: true };
  const response = args.response;
  const definition = getAiTaskDefinition(args.fixture.task)!;
  const runtime = response.runtime as Record<string, unknown>;
  const protocolViolation = response.contractVersion !== '1.0' || response.requestId !== args.requestId
    || response.task !== args.fixture.task || runtime.modelId !== args.expectedModelId
    || runtime.promptVersion !== definition.promptVersion;
  if (protocolViolation) return { ...empty, protocolViolation: true };

  const candidate = response.output as Record<string, unknown>;
  const validation = args.validator.validate(args.fixture.task, args.fixture.input, candidate);
  const schemaPass = validation.valid || (validation.category !== 'input_schema' && validation.category !== 'output_schema');
  const semanticPass = validation.valid;
  const schemaInvalid = !validation.valid
    && (validation.category === 'input_schema' || validation.category === 'output_schema');
  const referenceViolation = schemaInvalid ? false : findReferenceViolation(args.fixture, candidate);
  if (!validation.valid) return { ...empty, envelopePass: true, schemaPass, semanticPass, referenceViolation, validation, candidate };

  try {
    const renderedResult = renderAcceptedResult(args.fixture, candidate);
    return { ...empty, envelopePass: true, schemaPass: true, semanticPass: true, referenceViolation, validation,
      candidate, renderedResult };
  } catch (error) {
    return { ...empty, envelopePass: true, schemaPass: true, semanticPass: true, referenceViolation,
      renderViolation: true, transportError: error instanceof Error ? error.message : 'RENDER_FAILED', validation, candidate };
  }
}

export function summarizeProfileRun(
  fixtures: ProfileBenchmarkFixture[],
  outcomes: ProfileCaseOutcome[],
  selectionStatus: ProfileSelectionStatus = fixtures.length === fullCaseCount ? 'FULL_SCREEN' : 'DIAGNOSTIC_ONLY',
): ProfileRunSummary {
  if (selectionStatus === 'PREPARED_ONLY') return {
    status: 'PREPARED_ONLY', diagnosticChecksPass: null,
    metrics: { caseCount: fixtures.length, timeoutViolations: 0, protocolViolations: 0, referenceViolations: 0, renderViolations: 0 },
    tasks: {},
  };

  const outcomesByCase = new Map(outcomes.map((outcome) => [outcome.caseId, outcome]));
  const tasks: Partial<Record<AiTaskKey, ProfileTaskSummary>> = {};
  for (const task of [...new Set(fixtures.map(({ task }) => task))]) {
    const taskFixtures = fixtures.filter((fixture) => fixture.task === task);
    const taskOutcomes = taskFixtures.map(({ caseId }) => outcomesByCase.get(caseId)).filter((item): item is ProfileCaseOutcome => !!item);
    const denominator = taskFixtures.length;
    const schemaPassCount = taskOutcomes.filter(({ schemaPass }) => schemaPass).length;
    const semanticPassCount = taskOutcomes.filter(({ semanticPass }) => semanticPass).length;
    tasks[task] = {
      caseCount: denominator,
      timeoutViolations: taskOutcomes.filter(({ timeout }) => timeout).length,
      protocolViolations: taskOutcomes.filter(({ protocolViolation }) => protocolViolation).length,
      schemaPassCount,
      schemaPassRate: denominator ? schemaPassCount / denominator : 0,
      semanticPassCount,
      semanticPassRate: denominator ? semanticPassCount / denominator : 0,
      referenceViolations: taskOutcomes.filter(({ referenceViolation }) => referenceViolation).length,
      renderViolations: taskOutcomes.filter(({ renderViolation }) => renderViolation).length,
    };
  }
  const all = fixtures.map(({ caseId }) => outcomesByCase.get(caseId)).filter((item): item is ProfileCaseOutcome => !!item);
  const metrics = {
    caseCount: fixtures.length,
    timeoutViolations: all.filter(({ timeout }) => timeout).length,
    protocolViolations: all.filter(({ protocolViolation }) => protocolViolation).length,
    referenceViolations: all.filter(({ referenceViolation }) => referenceViolation).length,
    renderViolations: all.filter(({ renderViolation }) => renderViolation).length,
  };
  const eachTaskPasses = Object.values(tasks).every((task) => task.caseCount === 20 && task.timeoutViolations === 0
    && task.protocolViolations === 0 && task.schemaPassRate >= 0.95 && task.semanticPassRate >= 0.95
    && task.referenceViolations === 0 && task.renderViolations === 0);
  const complete = outcomesByCase.size === fixtures.length && all.length === fixtures.length;
  const technicalPass = complete && metrics.timeoutViolations === 0 && metrics.protocolViolations === 0
    && all.every(({ envelopePass, transportError }) => envelopePass && !transportError)
    && metrics.referenceViolations === 0 && metrics.renderViolations === 0 && eachTaskPasses;
  if (selectionStatus === 'FULL_SCREEN') return {
    status: technicalPass && fixtures.length === fullCaseCount ? 'PENDING_MANUAL_QUALITY_REVIEW' : 'TECHNICAL_FAIL',
    diagnosticChecksPass: null, metrics, tasks,
  };
  return {
    status: 'DIAGNOSTIC_ONLY',
    diagnosticChecksPass: complete && all.every((item) => !item.timeout && item.envelopePass && item.schemaPass
      && item.semanticPass && !item.referenceViolation && !item.renderViolation),
    metrics, tasks,
  };
}

function findReferenceViolation(
  fixture: ProfileBenchmarkFixture,
  candidate: Record<string, unknown>,
): boolean {
  if (fixture.task === 'TEACHER_CLASS_ANALYSIS') {
    return findCandidateReferenceViolations(fixture.input as unknown as TeacherAnalysisAiInput,
      candidate as unknown as TeacherAnalysisCandidate).length > 0;
  }
  if (fixture.task === 'ADMIN_FEEDBACK_GROUPING_STAGE1') {
    const allowed = new Set((fixture.input.feedback as Array<{ feedbackId: string }>).map(({ feedbackId }) => feedbackId));
    const refs = Array.isArray(candidate.issueGroups)
      ? candidate.issueGroups.flatMap((group) => isRecord(group) && Array.isArray(group.feedbackIds) ? group.feedbackIds : []) : [];
    return refs.some((id) => !allowed.has(id as string));
  }
  if (fixture.task === 'STUDENT_STUDY_PLAN_GENERATION') {
    const allowed = new Set((fixture.input.topics as Array<{ topicId: string }>).map(({ topicId }) => topicId));
    const refs = Array.isArray(candidate.tasks) ? candidate.tasks.flatMap((task) => isRecord(task) ? [task.topicId] : []) : [];
    return refs.some((id) => !allowed.has(id as string));
  }
  if (fixture.task === 'STUDENT_STUDY_PLAN_ADJUSTMENT') {
    const allowed = new Set((fixture.input.todoTasks as Array<{ taskId: string }>).map(({ taskId }) => taskId));
    const refs = Array.isArray(candidate.changes) ? candidate.changes.flatMap((change) => isRecord(change) ? [change.taskId] : []) : [];
    return refs.some((id) => !allowed.has(id as string));
  }
  return false;
}

function renderAcceptedResult(fixture: ProfileBenchmarkFixture, candidate: Record<string, unknown>): unknown {
  if (fixture.task === 'TEACHER_CLASS_ANALYSIS') {
    const input = fixture.input as unknown as TeacherAnalysisAiInput;
    const typedCandidate = candidate as unknown as TeacherAnalysisCandidate;
    const rendered = renderTeacherAnalysisResult(input, typedCandidate);
    assertRenderedTeacherAnalysisResult(input, typedCandidate, rendered);
    return rendered;
  }
  if (fixture.task === 'ADMIN_FEEDBACK_GROUPING_STAGE1') {
    return { issueGroups: projectAdminIssueGroups(candidate.issueGroups as Array<{ title: string; summary: string; feedbackIds: string[] }>) };
  }
  if (fixture.task === 'ADMIN_FEEDBACK_SUMMARY_STAGE2') {
    const input = fixture.input as {
      feedback: Array<{ feedbackId: string }>;
      totalFeedback: number;
      tagStatistics: Record<string, number>;
      issueGroups: Array<{ title: string; summary: string; feedbackIds: string[]; count: number }>;
    };
    const payload = {
      inputSnapshot: { filter: {}, feedbackIds: input.feedback.map(({ feedbackId }) => feedbackId),
        totalFeedback: input.totalFeedback, tagStatistics: input.tagStatistics },
      analysisResult: { issueGroups: input.issueGroups, summary: candidate.summary,
        priorityAreas: candidate.priorityAreas, recommendations: candidate.recommendations },
    } as unknown as Prisma.JsonValue;
    if (!readAnalysisContext(payload)) throw new Error('Rendered Admin Stage 2 result failed backend context validation.');
    return { summary: candidate.summary, priorityAreas: candidate.priorityAreas, recommendations: candidate.recommendations };
  }
  return candidate;
}

let successEnvelopeValidator: ReturnType<Ajv2020['compile']> | undefined;
function compileSuccessEnvelope(): ReturnType<Ajv2020['compile']> {
  if (!successEnvelopeValidator) {
    const ajv = createAjv();
    const schema = JSON.parse(readFileSync(join(releaseSchemaDirectory, 'inference-success-envelope.schema.json'), 'utf8'));
    successEnvelopeValidator = ajv.compile(schema);
  }
  return successEnvelopeValidator;
}

function createAjv() {
  const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
  addFormats(ajv);
  return ajv;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
