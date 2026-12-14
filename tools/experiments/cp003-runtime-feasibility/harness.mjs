/* global URL, process, fetch, AbortSignal, console, AbortController, setTimeout, DOMException, clearTimeout */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { collectCancellationTelemetry, discoverOllamaRunner, isProcessAlive, readNvidiaGpu, readOllamaRunnerSlots } from './telemetry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const manifest = JSON.parse(await readFile(path.join(root, 'deployment/model-manifest.json'), 'utf8'));
const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));
export function resolveGenerationOptions(environment = process.env) {
  if (environment.CP003_TOKENIZER_EQUIVALENCE !== 'VERIFIED') throw new Error('Generation blocked: GGUF tokenizer equivalence is not verified');
  const numPredict = Number(environment.CP003_NUM_PREDICT);
  if (!Number.isSafeInteger(numPredict) || numPredict < 1) throw new Error('Generation blocked: CP003_NUM_PREDICT must be a finite positive integer');
  return { ...manifest.ollama.options, num_predict: numPredict };
}
export const normalizeDigest = (digest) => digest?.replace(/^sha256:/i, '') ?? null;

export function validateOutput(raw, schema) {
  let value;
  try { value = JSON.parse(raw); } catch { return { valid: false, duplicateSlots: [] }; }
  const errors = [];
  const check = (item, rule, at = '$') => {
    if (rule.type === 'object') {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return errors.push(at);
      for (const key of rule.required ?? []) if (!(key in item)) errors.push(`${at}.${key}`);
      for (const [key, child] of Object.entries(item)) {
        if (!(key in (rule.properties ?? {}))) { if (rule.additionalProperties === false) errors.push(`${at}.${key}`); }
        else check(child, rule.properties[key], `${at}.${key}`);
      }
    } else if (rule.type === 'array') {
      if (!Array.isArray(item)) return errors.push(at);
      if (item.length > rule.maxItems) errors.push(`${at}.maxItems`);
      item.forEach((child, i) => check(child, rule.items, `${at}[${i}]`));
    } else if (rule.type === 'string' || Array.isArray(rule.type)) {
      const nullable = Array.isArray(rule.type) && item === null;
      if (!nullable && typeof item !== 'string') return errors.push(at);
      if (typeof item === 'string' && rule.minLength !== undefined && [...item].length < rule.minLength) errors.push(`${at}.minLength`);
      if (typeof item === 'string' && rule.maxLength !== undefined && [...item].length > rule.maxLength) errors.push(`${at}.maxLength`);
      if (rule.enum && !rule.enum.includes(item)) errors.push(`${at}.enum`);
    } else if (rule.type === 'number' && (typeof item !== 'number' || !Number.isFinite(item))) errors.push(at);
  };
  check(value, schema);
  const refs = value?.tasks?.map((task) => task.slotRef).filter((ref) => typeof ref === 'string') ?? [];
  const duplicateSlots = [...new Set(refs.filter((ref, i) => refs.indexOf(ref) !== i))];
  return { valid: errors.length === 0, duplicateSlots };
}

function buildSchema(slotRefs) {
  const text = (maxLength) => ({ type: 'string', minLength: 1, maxLength });
  return {
    type: 'object', additionalProperties: false, required: ['planTitle', 'tasks'],
    properties: {
      planTitle: text(80),
      tasks: {
        type: 'array', maxItems: 10,
        items: {
          type: 'object', additionalProperties: false,
          required: ['slotRef', 'topicId', 'title', 'goal', 'expectedMinutes', 'dueDate', 'priority', 'reason'],
          properties: {
            slotRef: { type: 'string', enum: slotRefs }, topicId: { type: 'string' },
            title: text(80), goal: text(140), expectedMinutes: { type: 'number' },
            dueDate: { type: 'string' }, priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
            reason: { type: ['string', 'null'], maxLength: 120 },
          },
        },
      },
    },
  };
}

function commandOutput(command, args) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function preflight() {
  const errors = [];
  let version = '';
  try { version = commandOutput('ollama', ['--version']); } catch { errors.push('ollama CLI unavailable'); }
  if (!version.includes(manifest.ollama.version)) errors.push(`Ollama version mismatch: expected ${manifest.ollama.version}, found ${version || 'unavailable'}`);
  let gpu = '';
  try { gpu = commandOutput('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader']); } catch { errors.push('NVIDIA GPU unavailable'); }
  if (!gpu.split('\n').some((name) => name.trim() === 'Tesla T4')) errors.push(`Tesla T4 not confirmed: ${gpu || 'unavailable'}`);
  let models;
  try {
    const response = await fetch(`${process.env.CP003_OLLAMA_URL ?? 'http://127.0.0.1:11434'}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    models = (await response.json()).models ?? [];
  } catch { errors.push('Ollama /api/tags unavailable'); }
  const exact = models?.find((model) => model.name === manifest.modelName && normalizeDigest(model.digest) === normalizeDigest(manifest.modelDigest));
  if (!exact) errors.push(`Pinned model digest absent: ${manifest.modelName} sha256:${manifest.modelDigest}`);
  return { ok: errors.length === 0, version, gpu, digest: exact?.digest ?? null, errors };
}

async function run() {
  const check = await preflight();
  console.log(JSON.stringify({ status: check.ok ? 'READY' : 'BLOCKED', ...check }));
  if (!check.ok) process.exitCode = 2;
  if (!check.ok || process.argv.includes('--preflight')) return;
  const generationOptions = resolveGenerationOptions();
  const runner = discoverOllamaRunner();
  let count = 0;
  for (const fixture of fixtures.slice(0, 3)) {
    count++;
    const schema = buildSchema(fixture.slotRefs);
    const prompt = `${fixture.instruction}\nSynthetic goal: ${fixture.goal}\nCandidate slots: ${fixture.slotRefs.join(', ')}. Return JSON only.`;
    const started = performance.now();
    const requestStartedAt = new Date().toISOString();
    const controller = new AbortController();
    let abortRequestedAt = null;
    const requestTimeout = setTimeout(() => controller.abort(new DOMException('60-second benchmark deadline', 'TimeoutError')), 60_000);
    const onAbort = () => { abortRequestedAt = new Date().toISOString(); };
    const onSignal = () => controller.abort(new DOMException('Benchmark cancelled by operator', 'AbortError'));
    controller.signal.addEventListener('abort', onAbort, { once: true });
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);
    try {
      const response = await fetch(`${process.env.CP003_OLLAMA_URL ?? 'http://127.0.0.1:11434'}/api/generate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: manifest.modelName, prompt, stream: false, format: schema, options: generationOptions }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Ollama HTTP ${response.status}`);
      const result = await response.json();
      const raw = typeof result.response === 'string' ? result.response : '';
      const validation = validateOutput(raw, schema);
      const complete = validation.valid && !result.done_reason?.includes('length');
      console.log(JSON.stringify({ fixture: fixture.id, latencyMs: Math.round(performance.now() - started), runtimeDurationNs: result.total_duration ?? null, promptTokens: result.prompt_eval_count ?? null, outputTokens: result.eval_count ?? null, jsonComplete: complete, taskCount: (() => { try { return JSON.parse(raw).tasks?.length ?? null; } catch { return null; } })(), validator: validation.valid && validation.duplicateSlots.length === 0 ? 'PASS' : 'FAIL', duplicateSlots: validation.duplicateSlots, doneReason: result.done_reason ?? null }));
    } catch {
      if (controller.signal.aborted) {
        const telemetry = await collectCancellationTelemetry({ signal: controller.signal, abortRequestedAt, runnerPid: runner.pid,
          readSlots: () => readOllamaRunnerSlots(runner.port), readGpu: async () => readNvidiaGpu(), isProcessAlive,
        });
        console.log(JSON.stringify({ fixture: fixture.id, requestStartedAt, abortRequestedAt, responseSettledAt: new Date().toISOString(),
          latencyMs: Math.round(performance.now() - started), status: controller.signal.reason?.name === 'TimeoutError' ? 'TIMEOUT' : 'CANCELLED', telemetry }));
        break;
      }
      console.log(JSON.stringify({ fixture: fixture.id, latencyMs: Math.round(performance.now() - started), status: 'ERROR' }));
    } finally {
      clearTimeout(requestTimeout);
      controller.signal.removeEventListener('abort', onAbort);
      process.removeListener('SIGINT', onSignal);
      process.removeListener('SIGTERM', onSignal);
    }
  }
  assert.ok(count <= 3);
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--self-test')) {
  const schema = { type: 'object', required: ['tasks'], additionalProperties: false, properties: { tasks: { type: 'array', maxItems: 1, items: { type: 'object', required: ['slotRef', 'title', 'priority'], additionalProperties: false, properties: { slotRef: { type: 'string', enum: ['slot-1'] }, title: { type: 'string', minLength: 1, maxLength: 3 }, priority: { type: 'string', enum: ['LOW', 'HIGH'] } } } } } };
  const valid = { tasks: [{ slotRef: 'slot-1', title: 'Ôn', priority: 'LOW' }] };
  assert.equal(validateOutput(JSON.stringify(valid), schema).valid, true);
  assert.equal(validateOutput('{"tasks":[', schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [valid.tasks[0], valid.tasks[0]] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], title: 'quá dài' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], title: '' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ ...valid, extra: true }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ slotRef: 'slot-1', title: 'Ôn' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], priority: 'URGENT' }] }), schema).valid, false);
  const repeats = validateOutput(JSON.stringify({ tasks: [valid.tasks[0], { ...valid.tasks[0], title: 'Học' }] }), { ...schema, properties: { tasks: { ...schema.properties.tasks, maxItems: 2 } } });
  assert.equal(repeats.valid, true);
  assert.deepEqual(repeats.duplicateSlots, ['slot-1']);
  assert.throws(() => resolveGenerationOptions({}), /tokenizer equivalence is not verified/);
  assert.equal(resolveGenerationOptions({ CP003_TOKENIZER_EQUIVALENCE: 'VERIFIED', CP003_NUM_PREDICT: '37' }).num_predict, 37);
  console.log('PASS self-test: valid, maxItems, maxLength, additionalProperties, required, enum, duplicate slot, finite num_predict');
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await run();
}
