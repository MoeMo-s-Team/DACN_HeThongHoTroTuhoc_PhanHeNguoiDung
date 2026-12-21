import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import os from 'node:os';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import dotenv from 'dotenv';
import { performance } from 'node:perf_hooks';
import { AiOutputValidator } from '../src/ai/ai-output.validator';
import { AiTaskKey, getAiTaskDefinition } from '../src/ai/ai-task.registry';
import { buildStudentAiBenchmarkFixtures, selectStudentBenchmarkRun, StudentBenchmarkOutcome, summarizeBenchmarkOutcomes } from '../src/ai/student-ai-benchmark.fixtures';

const repoRoot = resolve(__dirname, '../../..');
const schemaDir = join(repoRoot, 'apps/api/src/ai/schemas');
const manifestPath = join(repoRoot, 'deployment/model-manifest.json');
const runtimeTimeoutMs = 60_000;
type Manifest = {
  contractVersion: string;
  modelName: string;
  modelDigest: string;
  ollama: { version: string; runtimeModel: string; options: Record<string, unknown> };
  promptVersions: Record<string, string>;
};

export function resolveRuntimeConfig(environment: NodeJS.ProcessEnv, envFileContents: string) {
  const envFile = dotenv.parse(envFileContents);
  const port = environment.AI_RUNTIME_PORT?.trim() || envFile.AI_RUNTIME_PORT?.trim() || '8001';
  return {
    runtimeBaseUrl: (environment.AI_RUNTIME_BASE_URL?.trim() || envFile.AI_RUNTIME_BASE_URL?.trim() || `http://127.0.0.1:${port}`).replace(/\/$/, ''),
    token: environment.AI_RUNTIME_TOKEN?.trim() || envFile.AI_RUNTIME_TOKEN?.trim() || '',
  };
}

export function buildInferenceRequest(task: AiTaskKey, requestId: string, input: Record<string, unknown>) {
  return { contractVersion: '1.0', requestId, task, locale: 'vi-VN', input };
}

export function withInferenceTimeout<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs: number) {
  const controller = new AbortController();
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error('Inference exceeded its deadline'), { code: 'INFERENCE_TIMEOUT' }));
    }, timeoutMs);
  });
  return Promise.race([operation(controller.signal), deadline]).finally(() => clearTimeout(timer));
}

function hashFile(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function listServingSourceFiles(root = repoRoot, validatorSchemaDirectory = schemaDir) {
  const versions = ['release1', 'release2'];
  const schemaFiles = versions.flatMap((version) => {
    const runtimeSchemaDirectory = join(root, 'ai/app/schemas', version);
    const validatorDirectory = join(validatorSchemaDirectory, version);
    const runtimeSchemas = readdirSync(runtimeSchemaDirectory).filter((file) => file.endsWith('.schema.json')).sort();
    const validatorSchemas = readdirSync(validatorDirectory).filter((file) => file.endsWith('.schema.json')).sort();
    if (JSON.stringify(runtimeSchemas) !== JSON.stringify(validatorSchemas)
      || runtimeSchemas.some((file) => hashFile(join(runtimeSchemaDirectory, file)) !== hashFile(join(validatorDirectory, file)))) {
      throw new Error(`FastAPI and NestJS ${version} schemas do not match`);
    }
    return runtimeSchemas.map((file) => ({ version, file }));
  });
  if (schemaFiles.length !== 17) {
    throw new Error('AI schema overlay inventory is invalid');
  }
  return [
    { checkoutPath: 'ai/app/main.py', containerPath: '/app/app/main.py' },
    { checkoutPath: 'ai/app/config.py', containerPath: '/app/app/config.py' },
    { checkoutPath: 'ai/app/engine/ollama.py', containerPath: '/app/app/engine/ollama.py' },
    { checkoutPath: 'ai/app/tasks/registry.py', containerPath: '/app/app/tasks/registry.py' },
    ...versions.flatMap((version) => [
      { checkoutPath: `ai/app/schemas/${version}/SHA256SUMS`, containerPath: `/app/app/schemas/${version}/SHA256SUMS` },
      ...schemaFiles.filter((item) => item.version === version).map(({ file }) => ({
        checkoutPath: `ai/app/schemas/${version}/${file}`,
        containerPath: `/app/app/schemas/${version}/${file}`,
      })),
    ]),
    { checkoutPath: 'deployment/model-manifest.json', containerPath: '/app/model-manifest.json' },
  ];
}

export function assertServingSourceHashesMatch(localHashes: string[], remoteHashes: string[]) {
  if (localHashes.length !== remoteHashes.length || localHashes.some((hash, index) => hash !== remoteHashes[index])) {
    throw new Error('Serving FastAPI source/manifest/schema does not match this benchmark checkout');
  }
}

function docker(args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function loadSchema(version: string, file: string, ajv: Ajv2020) {
  return ajv.compile(JSON.parse(readFileSync(join(schemaDir, version, file), 'utf8')));
}

function assertSchema(valid: ReturnType<Ajv2020['compile']>, value: unknown, label: string) {
  if (!valid(value)) throw new Error(`${label} fixture is invalid: ${JSON.stringify(valid.errors ?? [])}`);
}

function checkReferenceBoundary(task: string, input: Record<string, unknown>, output: Record<string, unknown>) {
  if (task === 'STUDENT_LEARNING_ANALYSIS') {
    const allowed = new Set((input.assessments as Array<{ topicId: string }>).map(({ topicId }) => topicId));
    return (output.priorityTopics as Array<{ topicId: string }>).some(({ topicId }) => !allowed.has(topicId));
  }
  if (task === 'STUDENT_STUDY_PLAN_GENERATION') {
    const allowed = new Set((input.topics as Array<{ topicId: string }>).map(({ topicId }) => topicId));
    return (output.tasks as Array<{ topicId: string }>).some(({ topicId }) => !allowed.has(topicId));
  }
  const allowed = new Set((input.todoTasks as Array<{ taskId: string }>).map(({ taskId }) => taskId));
  return (output.changes as Array<{ taskId: string }>).some(({ taskId }) => !allowed.has(taskId));
}

function verifyServingBinding(manifest: Manifest, runtimeConfig: ReturnType<typeof resolveRuntimeConfig>) {
  const { runtimeBaseUrl, token } = runtimeConfig;
  if (!runtimeBaseUrl || !token) throw new Error('AI_RUNTIME_BASE_URL and AI_RUNTIME_TOKEN must be configured in the backend environment');
  const servingFiles = listServingSourceFiles();

  const expectedModel = `${manifest.modelName}@sha256:${manifest.modelDigest}`;
  const tags = JSON.parse(docker(['exec', 'ai-runtime-1', 'python', '-c',
    'import json,urllib.request; print(json.dumps(json.load(urllib.request.urlopen("http://ollama:11434/api/tags"))["models"]))'])) as Array<{ name: string; digest: string }>;
  if (!tags.some((model) => model.name === manifest.ollama.runtimeModel && model.digest === manifest.modelDigest)) {
    throw new Error('Ollama model digest does not match deployment/model-manifest.json');
  }

  const remoteHashes = docker(['exec', 'ai-runtime-1', 'sha256sum', ...servingFiles.map(({ containerPath }) => containerPath)])
    .split('\n').map((line) => line.trim().split(/\s+/)[0]);
  const localHashes = servingFiles.map(({ checkoutPath }) => hashFile(join(repoRoot, checkoutPath)));
  assertServingSourceHashesMatch(localHashes, remoteHashes);

  const runtimeImageId = docker(['inspect', '--format={{.Image}}', 'ai-runtime-1']);
  const ollamaVersion = docker(['exec', 'ai-ollama-1', 'ollama', '--version']);
  if (!ollamaVersion.includes(manifest.ollama.version)) throw new Error('Running Ollama version does not match deployment/model-manifest.json');
  return { runtimeBaseUrl: runtimeBaseUrl.replace(/\/$/, ''), token, expectedModel, runtimeImageId, ollamaVersion,
    modelDigest: manifest.modelDigest, manifestSha256: hashFile(manifestPath), sourceSha256: Object.fromEntries(servingFiles.map(({ checkoutPath }, index) => [checkoutPath, localHashes[index]])) };
}

async function run() {
  const selection = selectStudentBenchmarkRun(process.argv.slice(2));
  const selectedTasks = selection.taskFixtures.map(({ task }) => task);
  const envFile = join(repoRoot, '.env');
  const runtimeConfig = resolveRuntimeConfig(process.env, existsSync(envFile) ? readFileSync(envFile, 'utf8') : '');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
  const binding = verifyServingBinding(manifest, runtimeConfig);
  const ready = await fetch(`${binding.runtimeBaseUrl}/health/ready`, { signal: AbortSignal.timeout(5_000) });
  if (!ready.ok) throw new Error(`FastAPI readiness failed with HTTP ${ready.status}`);

  const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
  addFormats(ajv);
  const outputValidator = new AiOutputValidator(join(schemaDir, 'release1'));
  const report = {
    reportVersion: '1.0',
    status: selection.status,
    scope: selection.status === 'TRIAGE_ONLY' ? 'ONE_CASE_TRIAGE' : 'PARTIAL_STUDENT_TASK_SCOPE',
    startedAt: new Date().toISOString(),
    host: { platform: `${os.platform()} ${os.release()}`, cpuModel: os.cpus()[0]?.model,
      logicalCpuCount: os.cpus().length, totalMemoryBytes: os.totalmem() },
    contractVersion: manifest.contractVersion,
    manifest: { modelName: manifest.modelName, modelDigest: manifest.modelDigest, options: manifest.ollama.options,
      sha256: binding.manifestSha256, tokenizerId: 'UNVERIFIED', tokenizerMethod: 'UNVERIFIED' },
    binding: { runtimeImageId: binding.runtimeImageId, ollamaVersion: binding.ollamaVersion,
      sourceSha256: binding.sourceSha256, runtimeModelId: binding.expectedModel },
    fixtureSet: Object.fromEntries(selectedTasks.map((task) => [task, createHash('sha256')
      .update(JSON.stringify(buildStudentAiBenchmarkFixtures(task))).digest('hex')])),
    capacityProfile: { status: 'BLOCKED_PENDING_TOKENIZER_AND_OWNER_APPROVAL', contextWindowTokens: manifest.ollama.options.num_ctx,
      reservedOutputTokens: manifest.ollama.options.num_predict, promptAndSchemaOverheadTokens: null, inputSafetyMarginTokens: null,
      capacityFixtureStatus: 'STRESS_CASES_PRESENT_BUT_NEAR_BUDGET_CANNOT_BE_PROVEN_WITHOUT_TOKENIZER_AND_BUDGET' },
    tasks: {} as Record<string, unknown>,
  };

  const capturePath = selection.capturePath;
  const reportPath = selection.reportPath;
  const captured: Record<string, unknown>[] = [];

  for (const { task, fixtures } of selection.taskFixtures) {
    const definition = getAiTaskDefinition(task)!;
    if (manifest.promptVersions[task] !== definition.promptVersion) throw new Error(`Manifest promptVersion mismatch for ${task}`);
    const inputSchema = loadSchema(definition.schemaPackVersion, definition.inputSchema, ajv);
    const outputSchema = loadSchema(definition.schemaPackVersion, definition.outputSchema, ajv);
    for (const fixture of fixtures) assertSchema(inputSchema, fixture.input, `${fixture.id} input`);
    const outcomes: StudentBenchmarkOutcome[] = [];
    const cases: Record<string, unknown>[] = [];

    for (const fixture of fixtures) {
      const requestId = randomUUID();
      const startedAt = performance.now();
      let timeout = false;
      let transportError: string | null = null;
      let httpStatus: number | null = null;
      let envelopeValid = false;
      let output: Record<string, unknown> | null = null;
      let responseBody = '';
      try {
        const result = await withInferenceTimeout(async (signal) => {
          const response = await fetch(`${binding.runtimeBaseUrl}/v1/infer`, {
            method: 'POST',
            headers: { authorization: `Bearer ${binding.token}`, 'content-type': 'application/json' },
            body: JSON.stringify(buildInferenceRequest(task, requestId, fixture.input)),
            signal,
          });
          return { status: response.status, body: await response.text() };
        }, runtimeTimeoutMs);
        httpStatus = result.status;
        responseBody = result.body;
        if (httpStatus === 200) {
          try {
            const envelope: unknown = JSON.parse(responseBody);
            if (envelope && typeof envelope === 'object' && !Array.isArray(envelope)) {
              const item = envelope as Record<string, unknown>;
              const runtime = item.runtime as Record<string, unknown> | undefined;
              envelopeValid = Object.keys(item).length === 5 && item.contractVersion === '1.0' && item.requestId === requestId
                && item.task === task && !!item.output && typeof item.output === 'object' && !Array.isArray(item.output)
                && !!runtime && runtime.modelId === binding.expectedModel && runtime.promptVersion === definition.promptVersion;
              if (envelopeValid) output = item.output as Record<string, unknown>;
            }
          } catch {
            transportError = 'MALFORMED_RESPONSE';
          }
        } else {
          const errorCode = (() => {
            try { return (JSON.parse(responseBody) as { error?: { code?: string } }).error?.code; } catch { return undefined; }
          })();
          transportError = errorCode ?? `HTTP_${httpStatus}`;
        }
      } catch (error) {
        timeout = error && typeof error === 'object' && 'code' in error && error.code === 'INFERENCE_TIMEOUT';
        transportError = timeout ? 'TIMEOUT' : 'TRANSPORT_OR_PROTOCOL_FAILURE';
      }
      const elapsedMs = Math.round(performance.now() - startedAt);
      const outputSchemaPass = !!output && !!outputSchema(output);
      const semanticFailure = outputSchemaPass ? definition.validateSemantics(fixture.input, output!) : undefined;
      const semanticPass = outputSchemaPass && !semanticFailure;
      const referenceBoundaryViolation = outputSchemaPass ? checkReferenceBoundary(task, fixture.input, output!) : null;
      const crossCheck = output ? outputValidator.validate(task, fixture.input, output) : null;
      const combinedValidatorPass = crossCheck?.valid ?? false;
      const outcome: StudentBenchmarkOutcome = { timeout, outputSchemaPass, semanticPass,
        referenceBoundaryViolation, hardBoundaryViolation: null, manualQuality: null };
      outcomes.push(outcome);
      const result = { fixtureId: fixture.id, fixtureKind: fixture.kind, requestId, elapsedMs, httpStatus,
        transportError, envelopeValid, outputSchemaPass, semanticPass, semanticReason: semanticFailure?.reason ?? null,
        referenceBoundaryViolation, combinedValidatorPass, hardBoundaryViolation: null, manualQuality: null };
      cases.push(result);
      if (output) captured.push({ task, fixtureId: fixture.id, input: fixture.input, output });
      process.stderr.write(`${task} ${fixture.id} ${elapsedMs}ms ${timeout ? 'TIMEOUT' : httpStatus ?? transportError}\n`);
    }
    const metrics = summarizeBenchmarkOutcomes(outcomes);
    const checks = { fixtureCoverage: cases.length === 20 && cases.filter(({ fixtureKind }) => fixtureKind === 'normal').length === 10
      && cases.filter(({ fixtureKind }) => fixtureKind === 'boundary').length === 10,
      timeout: metrics.timeoutViolations === 0, schema: metrics.outputSchemaPassRate >= 0.95,
      semantics: metrics.semanticPassRate >= 0.95, references: metrics.referenceBoundaryEvaluations === metrics.caseCount && metrics.referenceBoundaryViolations === 0,
      manualQuality: metrics.manualQualityMean !== null && metrics.manualQualityMean >= 4,
      hardBoundaryReview: metrics.hardBoundaryReviews === metrics.caseCount && metrics.hardBoundaryViolations === 0 };
    report.tasks[task] = { promptVersion: definition.promptVersion, metrics, checks,
      status: Object.values(checks).every(Boolean) ? 'PASS_PENDING_PROFILE_GATES' : 'UNVERIFIED_OR_FAIL', cases };
  }

  (report as { finishedAt?: string }).finishedAt = new Date().toISOString();
  if (capturePath) {
    mkdirSync(dirname(resolve(capturePath)), { recursive: true });
    writeFileSync(resolve(capturePath), `${captured.map((item) => JSON.stringify(item)).join('\n')}\n`, { mode: 0o600 });
  }
  if (reportPath) {
    mkdirSync(dirname(resolve(reportPath)), { recursive: true });
    writeFileSync(resolve(reportPath), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  }
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown benchmark error';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
