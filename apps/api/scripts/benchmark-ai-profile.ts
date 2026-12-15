import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve, sep } from 'node:path';
import os from 'node:os';
import dotenv from 'dotenv';
import { performance } from 'node:perf_hooks';
import { AI_TASK_KEYS } from '../src/ai/ai-task.registry';
import { AiOutputValidator } from '../src/ai/ai-output.validator';
import { buildInferenceRequest } from './benchmark-student-ai';
import {
  assertProfileManifest,
  evaluateProfileCase,
  parseProfileBenchmarkArgs,
  ProfileBenchmarkArgs,
  ProfileCaseOutcome,
  selectProfileBenchmarkRun,
  summarizeProfileRun,
  validateProfileFixtureInputs,
} from '../src/ai/profile-benchmark.runner';
import { buildProfileBenchmarkFixtures, ProfileBenchmarkFixture } from '../src/ai/profile-benchmark.fixtures';

const repoRoot = resolve(__dirname, '../../..');
const resultDirectory = join(repoRoot, 'ai/benchmark/ai-profile/results');
const runtimeTimeoutMs = 60_000;
type FileDigest = { path: string; sha256: string };
type DockerInspect = {
  Config?: { Env?: string[]; Image?: string };
  Image?: string;
  NetworkSettings?: {
    Ports?: Record<string, Array<{ HostIp?: string; HostPort?: string }> | null>;
    Networks?: Record<string, { Aliases?: string[]; IPAddress?: string }>;
  };
};

export function resolveAiModelManifestPath(environment: string[]): string {
  const value = environment.find((entry) => entry.startsWith('AI_MODEL_MANIFEST='))?.slice('AI_MODEL_MANIFEST='.length).trim();
  const path = value || '/app/model-manifest.json';
  if (!path.startsWith('/') || path.split('/').includes('..')) throw new Error('Runtime AI_MODEL_MANIFEST path is invalid.');
  return path;
}

export function assertProfileManifestDigest(expected: string, actual: string): void {
  if (!/^[a-f0-9]{64}$/u.test(expected) || expected !== actual) {
    throw new Error('Runtime model manifest hash does not match the selected profile manifest.');
  }
}

export function assertExactOllamaVersion(output: string, expected: string): void {
  const match = output.match(/\bollama version is ([0-9]+\.[0-9]+\.[0-9]+)\b/iu);
  if (!match || match[1] !== expected) throw new Error('Running Ollama version does not match the candidate manifest.');
}

export function buildRuntimeInventoryPython(): string {
  return [
    'import hashlib,json,pathlib,sys; ',
    'root=pathlib.Path(sys.argv[1]); ',
    'files=[{"path":"app/"+p.relative_to(root).as_posix(),"sha256":hashlib.sha256(p.read_bytes()).hexdigest()} ',
    'for p in root.rglob("*") if p.is_file() and "__pycache__" not in p.parts and p.suffix != ".pyc"]; ',
    'print(json.dumps(sorted(files,key=lambda x:x["path"])))',
  ].join('');
}

export function assertProfileFileInventory(expected: FileDigest[], actual: FileDigest[]): void {
  const normalize = (files: FileDigest[]) => files.map(({ path, sha256 }) => ({ path: path.replace(/\\/gu, '/'), sha256 }))
    .sort((left, right) => left.path.localeCompare(right.path));
  const expectedFiles = normalize(expected);
  const actualFiles = normalize(actual);
  if (expectedFiles.length !== actualFiles.length || expectedFiles.some(({ path }, index) => path !== actualFiles[index]?.path)) {
    throw new Error('Runtime application source/schema file inventory does not match the checkout.');
  }
  if (expectedFiles.some(({ sha256 }, index) => sha256 !== actualFiles[index]?.sha256)) {
    throw new Error('Runtime application source/schema file hash does not match the checkout.');
  }
}

export function assertProfileDockerTopology(runtimeValue: unknown, ollamaValue: unknown, runtimeBaseUrl: string) {
  if (!isRecord(runtimeValue) || !isRecord(ollamaValue)) throw new Error('Docker container inspection data is invalid.');
  const runtime = runtimeValue as DockerInspect;
  const ollama = ollamaValue as DockerInspect;
  const url = parseLocalRuntimeUrl(runtimeBaseUrl);
  const bindings = runtime.NetworkSettings?.Ports?.['8001/tcp'] ?? [];
  if (!bindings.some((binding) => Number(binding.HostPort) === Number(url.port)
    && ['127.0.0.1', '::1'].includes(binding.HostIp ?? ''))) {
    throw new Error('AI_RUNTIME_BASE_URL port does not map to the inspected runtime container.');
  }
  const env = runtime.Config?.Env ?? [];
  const ollamaUrlValue = env.find((entry) => entry.startsWith('OLLAMA_BASE_URL='))?.slice('OLLAMA_BASE_URL='.length).trim()
    || 'http://127.0.0.1:11434';
  const ollamaUrl = new URL(ollamaUrlValue);
  const ollamaPort = Number(ollamaUrl.port || (ollamaUrl.protocol === 'https:' ? 443 : 80));
  const runtimeNetworks = runtime.NetworkSettings?.Networks ?? {};
  const ollamaNetworks = ollama.NetworkSettings?.Networks ?? {};
  const sharedNetwork = Object.keys(runtimeNetworks).find((name) => {
    const target = ollamaNetworks[name];
    return !!target && ((target.Aliases ?? []).includes(ollamaUrl.hostname) || target.IPAddress === ollamaUrl.hostname);
  });
  if (!sharedNetwork || ollamaPort !== 11434) {
    throw new Error('Runtime OLLAMA_BASE_URL does not resolve to the inspected Ollama container alias and port.');
  }
  return { runtimeHostPort: Number(url.port), ollamaHost: ollamaUrl.hostname, ollamaPort, sharedNetwork };
}

export async function runProfileBenchmark(args: string[] = process.argv.slice(2)): Promise<number> {
  const options = parseProfileBenchmarkArgs(args);
  const fixtures = buildProfileBenchmarkFixtures();
  validateProfileFixtureInputs(fixtures);
  const selection = selectProfileBenchmarkRun(fixtures, options);
  const manifestPath = resolve(repoRoot, options.manifestPath);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown;
  assertProfileManifest(manifest);
  const manifestSha256 = sha256(readFileSync(manifestPath));
  const startedAt = new Date().toISOString();
  const timestamp = startedAt.replace(/[:.]/gu, '-');
  mkdirSync(resultDirectory, { recursive: true, mode: 0o700 });
  try { chmodSync(resultDirectory, 0o700); } catch { /* Windows ACLs control access on Windows. */ }
  const reportPath = join(resultDirectory, `ai-profile-report-${timestamp}.json`);
  const capturePath = join(resultDirectory, `ai-profile-captures-${timestamp}.jsonl`);
  const manualReviewPath = join(resultDirectory, `ai-profile-manual-review-${timestamp}.csv`);
  const captured: Record<string, unknown>[] = [];
  const outcomes: ProfileCaseOutcome[] = [];

  if (options.prepareOnly) {
    for (const fixture of selection.fixtures) captured.push({ preparedOnly: true, ...fixture });
  } else {
    const runtimeConfig = readRuntimeConfig();
    const binding = verifyDockerRuntimeBinding(options, runtimeConfig.runtimeBaseUrl, manifestPath, manifest, manifestSha256);
    const ready = await fetch(`${runtimeConfig.runtimeBaseUrl}/health/ready`, { signal: AbortSignal.timeout(5_000) });
    if (!ready.ok) throw new Error(`FastAPI readiness check failed with HTTP ${ready.status}.`);
    const validator = new AiOutputValidator();
    for (const fixture of selection.fixtures) {
      const requestId = randomUUID();
      const request = buildInferenceRequest(fixture.task, requestId, fixture.input);
      const payload = JSON.stringify(request);
      const started = performance.now();
      let responseStatus: number | null = null;
      let runtimeResponse: unknown = null;
      let transportError: string | undefined;
      let timeout = false;
      try {
        const response = await fetch(`${runtimeConfig.runtimeBaseUrl}/v1/infer`, {
          method: 'POST', headers: { authorization: `Bearer ${runtimeConfig.token}`, 'content-type': 'application/json' },
          body: payload, signal: AbortSignal.timeout(runtimeTimeoutMs),
        });
        responseStatus = response.status;
        if (response.ok) {
          try { runtimeResponse = await response.json(); } catch { transportError = 'INVALID_JSON_RESPONSE'; }
        } else transportError = `HTTP_${response.status}`;
      } catch (error) {
        timeout = isTimeout(error);
        transportError = timeout ? 'INFERENCE_TIMEOUT' : 'NETWORK_FAILURE';
      }
      const elapsedMs = Math.round((performance.now() - started) * 100) / 100;
      const outcome = evaluateProfileCase({ fixture, requestId,
        expectedModelId: `${manifest.modelName}@sha256:${manifest.modelDigest}`,
        response: runtimeResponse, validator, timeout, transportError });
      outcomes.push(outcome);
      captured.push({ caseId: fixture.caseId, task: fixture.task, kind: fixture.kind, focus: fixture.focus, input: fixture.input,
        requestId, elapsedMs, requestPayloadBytes: Buffer.byteLength(payload), responseStatus, transportError: outcome.transportError,
        candidate: outcome.candidate, validation: outcome.validation, renderedResult: outcome.renderedResult,
        outcome: { timeout: outcome.timeout, envelopePass: outcome.envelopePass, protocolViolation: outcome.protocolViolation,
          schemaPass: outcome.schemaPass, semanticPass: outcome.semanticPass, referenceViolation: outcome.referenceViolation,
          renderViolation: outcome.renderViolation } });
    }
    const summary = summarizeProfileRun(selection.fixtures, outcomes, selection.status);
    const report = buildReport(options, selection, manifest, manifestSha256, binding, startedAt, summary, captured);
    writeArtifacts(report, captured, selection.fixtures, reportPath, capturePath, manualReviewPath);
    process.stdout.write(`Structured six-task AI profile benchmark: ${summary.status}\n`);
    process.stdout.write(`Cases: ${summary.metrics.caseCount}; timeout=${summary.metrics.timeoutViolations}; protocol=${summary.metrics.protocolViolations}; reference=${summary.metrics.referenceViolations}; render=${summary.metrics.renderViolations}\n`);
    process.stdout.write(`Report: ${reportPath}\nCaptures: ${capturePath}\nManual review: ${manualReviewPath}\n`);
    return summary.status === 'TECHNICAL_FAIL' || (summary.status === 'DIAGNOSTIC_ONLY' && summary.diagnosticChecksPass !== true) ? 1 : 0;
  }

  const summary = summarizeProfileRun(selection.fixtures, [], 'PREPARED_ONLY');
  const report = buildReport(options, selection, manifest, manifestSha256, null, startedAt, summary, captured);
  writeArtifacts(report, captured, selection.fixtures, reportPath, capturePath, manualReviewPath);
  process.stdout.write(`Structured six-task AI profile benchmark: ${summary.status}\n`);
  process.stdout.write(`Tasks: ${AI_TASK_KEYS.length}; cases=${summary.metrics.caseCount}\n`);
  process.stdout.write(`Report: ${reportPath}\nCaptures: ${capturePath}\nManual review: ${manualReviewPath}\n`);
  return 0;
}

function verifyDockerRuntimeBinding(
  options: ProfileBenchmarkArgs,
  runtimeBaseUrl: string,
  manifestPath: string,
  manifest: Record<string, unknown>,
  manifestSha256: string,
) {
  if (!options.runtimeContainer || !options.ollamaContainer) throw new Error('Live benchmark requires --runtime-container and --ollama-container.');
  const runtimeInspect = inspectContainer(options.runtimeContainer);
  const ollamaInspect = inspectContainer(options.ollamaContainer);
  const topology = assertProfileDockerTopology(runtimeInspect, ollamaInspect, runtimeBaseUrl);
  const manifestContainerPath = resolveAiModelManifestPath(runtimeInspect.Config?.Env ?? []);
  const mountedDigest = parseSha256(dockerExec(options.runtimeContainer, ['sha256sum', manifestContainerPath]));
  assertProfileManifestDigest(manifestSha256, mountedDigest);
  const localInventory = listLocalRuntimeFiles();
  assertProfileFileInventory(localInventory, listRuntimeContainerFiles(options.runtimeContainer));
  const version = dockerExec(options.ollamaContainer, ['ollama', '--version']);
  const ollamaConfig = manifest.ollama as Record<string, unknown>;
  assertExactOllamaVersion(version, String(ollamaConfig.version));
  const ollamaBaseUrl = runtimeInspect.Config?.Env?.find((entry) => entry.startsWith('OLLAMA_BASE_URL='))
    ?.slice('OLLAMA_BASE_URL='.length) || 'http://127.0.0.1:11434';
  const modelData = getOllamaModelTags(options.runtimeContainer, ollamaBaseUrl);
  const modelName = String(ollamaConfig.runtimeModel);
  const modelDigest = String(manifest.modelDigest);
  if (!modelData.some((model) => model.name === modelName && model.digest === modelDigest)) {
    throw new Error('Running Ollama model name/digest does not match the candidate manifest.');
  }
  let gpuObservation = 'GPU telemetry unavailable';
  try { gpuObservation = dockerExec(options.ollamaContainer, ['nvidia-smi', '--query-gpu=name,memory.total,memory.used', '--format=csv,noheader']); }
  catch { /* Keep unavailable telemetry explicit; never infer hardware from the manifest. */ }
  return { ...topology, runtimeContainer: options.runtimeContainer, ollamaContainer: options.ollamaContainer,
    runtimeImageId: runtimeInspect.Image ?? null, ollamaImageId: ollamaInspect.Image ?? null,
    manifestContainerPath, manifestSha256, runtimeFileInventory: localInventory, ollamaVersion: version,
    modelName, modelDigest, ollamaOptions: ollamaConfig.options, gpuObservation, manifestPath };
}

function inspectContainer(name: string): DockerInspect {
  const value = JSON.parse(execFileSync('docker', ['inspect', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  if (!Array.isArray(value) || value.length !== 1 || !isRecord(value[0])) throw new Error(`Cannot inspect Docker container ${name}.`);
  return value[0] as DockerInspect;
}

function dockerExec(container: string, args: string[]): string {
  return execFileSync('docker', ['exec', container, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function listLocalRuntimeFiles(): FileDigest[] {
  const root = join(repoRoot, 'ai/app');
  const files: FileDigest[] = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === '__pycache__' || entry.name.endsWith('.pyc')) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push({ path: `app/${relative(root, path).split(sep).join('/')}`, sha256: sha256(readFileSync(path)) });
    }
  };
  walk(root);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

function listRuntimeContainerFiles(container: string): FileDigest[] {
  const value = JSON.parse(dockerExec(container, ['python', '-c', buildRuntimeInventoryPython(), '/app/app']));
  if (!Array.isArray(value)) throw new Error('Runtime file inventory is invalid.');
  return value as FileDigest[];
}

function getOllamaModelTags(container: string, baseUrl: string): Array<{ name: string; digest: string }> {
  const code = 'import json,sys,urllib.request; r=urllib.request.urlopen(sys.argv[1].rstrip("/")+"/api/tags",timeout=5); print(json.dumps(json.load(r).get("models",[])))';
  const value = JSON.parse(dockerExec(container, ['python', '-c', code, baseUrl]));
  if (!Array.isArray(value)) throw new Error('Ollama model inventory response is invalid.');
  return value as Array<{ name: string; digest: string }>;
}

function readRuntimeConfig() {
  const envPath = join(repoRoot, '.env');
  const local = dotenv.parse(existsSync(envPath) ? readFileSync(envPath, 'utf8') : '');
  const runtimeBaseUrl = (process.env.AI_RUNTIME_BASE_URL?.trim() || local.AI_RUNTIME_BASE_URL?.trim() || 'http://127.0.0.1:8001').replace(/\/$/u, '');
  const token = process.env.AI_RUNTIME_TOKEN?.trim() || local.AI_RUNTIME_TOKEN?.trim() || '';
  parseLocalRuntimeUrl(runtimeBaseUrl);
  if (!token) throw new Error('AI_RUNTIME_TOKEN must be configured in the private backend environment.');
  return { runtimeBaseUrl, token };
}

function parseLocalRuntimeUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !url.port) {
    throw new Error('AI_RUNTIME_BASE_URL must be a localhost HTTP endpoint with an explicit port.');
  }
  return url;
}

function buildReport(
  options: ProfileBenchmarkArgs,
  selection: ReturnType<typeof selectProfileBenchmarkRun>,
  manifest: Record<string, unknown>,
  manifestSha256: string,
  binding: Record<string, unknown> | null,
  startedAt: string,
  summary: ReturnType<typeof summarizeProfileRun>,
  captures: Record<string, unknown>[],
) {
  const host = { platform: `${os.platform()} ${os.release()}`, cpuModel: os.cpus()[0]?.model ?? null,
    logicalCpuCount: os.cpus().length, totalMemoryBytes: os.totalmem() };
  const taskCounts = Object.fromEntries(AI_TASK_KEYS.map((task) => [task,
    { selected: selection.fixtures.filter((fixture) => fixture.task === task).length, cases: summary.tasks[task] ?? null }]));
  return {
    reportVersion: '1.0', status: summary.status, mode: selection.status,
    scope: 'SIX_TASK_SYNTHETIC_CONFORMANCE_SCREEN_NOT_CAPACITY_CERTIFICATION', startedAt, finishedAt: new Date().toISOString(), host,
    manifest: { path: options.manifestPath, sha256: manifestSha256, contractVersion: manifest.contractVersion,
      modelName: manifest.modelName, modelDigest: manifest.modelDigest, quantization: manifest.quantization,
      options: (manifest.ollama as Record<string, unknown>).options, promptVersions: manifest.promptVersions,
      taskSchemaPacks: manifest.taskSchemaPacks },
    binding, fixtureSetSha256: sha256(JSON.stringify(selection.fixtures)), tasks: taskCounts,
    metrics: summary.metrics, diagnosticChecksPass: summary.diagnosticChecksPass,
    capacity: { status: 'BLOCKED_PENDING_TOKENIZER_ESTIMATOR_OVERHEAD_MARGIN_AND_NEAR_BUDGET_FIXTURES',
      capacityCertification: 'NONE', applicationDispatch: 'UNCHANGED_FAIL_CLOSED' },
    selectedCaseIds: selection.fixtures.map(({ caseId }) => caseId), artifacts: {}, captureCount: captures.length,
  };
}

function writeArtifacts(
  report: Record<string, unknown>, captures: Record<string, unknown>[], fixtures: ProfileBenchmarkFixture[],
  reportPath: string, capturePath: string, manualReviewPath: string,
): void {
  const artifacts = { report: reportPath, captures: capturePath, manualReview: manualReviewPath };
  writeFileSync(reportPath, `${JSON.stringify({ ...report, artifacts }, null, 2)}\n`, { mode: 0o600 });
  writeFileSync(capturePath, captures.map((capture) => JSON.stringify(capture)).join('\n') + (captures.length ? '\n' : ''), { mode: 0o600 });
  const header = ['caseId', 'task', 'relevance', 'groundedness', 'actionability', 'vietnameseClarity', 'boundary', 'hardFailure', 'rationale'];
  const rows = fixtures.map(({ caseId, task }) => [caseId, task, '', '', '', '', '', '', '']);
  writeFileSync(manualReviewPath, [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n', { mode: 0o600 });
  for (const path of [reportPath, capturePath, manualReviewPath]) {
    try { chmodSync(path, 0o600); } catch { /* Windows ACLs control access on Windows. */ }
  }
}

function csvField(value: string): string { return /[",\r\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value; }
function sha256(value: string | Buffer): string { return createHash('sha256').update(value).digest('hex'); }
function parseSha256(value: string): string {
  const match = value.match(/^([a-f0-9]{64})\s/u);
  if (!match) throw new Error('Container sha256sum output is invalid.');
  return match[1];
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isTimeout(error: unknown): boolean { return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError'); }

if (require.main === module) {
  runProfileBenchmark().then((exitCode) => { process.exitCode = exitCode; }).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Unknown profile benchmark failure'}\n`);
    process.exitCode = 1;
  });
}
