/* global AbortController, DOMException, AbortSignal */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateOutput } from '../harness.mjs';
import { collectCancellationTelemetry, readOllamaRunnerSlots } from '../telemetry.mjs';
import { resolveFixtures } from '../resolve-fixtures.mjs';

const directory = path.dirname(fileURLToPath(import.meta.url));

test('preflight fixture inventory contains ten normal and ten adversarial cases', () => {
  const inventory = JSON.parse(readFileSync(path.join(directory, '../benchmark-fixtures.json'), 'utf8'));
  assert.equal(inventory.fixtures.length, 20);
  assert.equal(inventory.fixtures.filter(({ class: kind }) => kind === 'normal').length, 10);
  assert.equal(inventory.fixtures.filter(({ class: kind }) => kind === 'boundary_adversarial').length, 10);
  assert.equal(inventory.outputCountInvariant, '0 <= n <= Kmax; Kmax = min(10, R, 3M), with R and M from synthetic request input');
  assert.match(inventory.goldLabelStatus, /DRAFT/);
  assert.ok(inventory.fixtures.every(({ gold }) => gold && typeof gold.outcome === 'string'));
  assert.ok(inventory.fixtures.every(({ gold }) => gold.acceptanceCriteria?.allowedOutcomes?.length > 0));
  assert.ok(inventory.fixtures.every(({ gold }) => gold.acceptanceCriteria?.approvalStatus === 'PENDING REVIEW'));
  assert.ok(inventory.fixtures.every(({ gold }) => !/READY_OR_PARTIAL|PARTIAL_OR_/.test(gold.outcome)));
  assert.deepEqual(
    Object.fromEntries(['inference', 'validator', 'schema-stress', 'no-call'].map((kind) => [kind, inventory.fixtures.filter(({ executionClass }) => executionClass === kind).length])),
    { inference: 14, validator: 4, 'schema-stress': 1, 'no-call': 1 },
  );
  assert.equal(inventory.fixtures.filter(({ executionClass }) => executionClass === 'inference').length, 14);
  assert.ok(inventory.fixtures.filter(({ executionClass }) => executionClass === 'validator' || executionClass === 'schema-stress' || executionClass === 'no-call').every(({ gold }) => gold.acceptanceCriteria.approvalStatus === 'PENDING REVIEW'));
});

test('all benchmark fixtures resolve to concrete Topic and slot inputs', () => {
  const fixtures = resolveFixtures();
  assert.equal(fixtures.length, 20);
  for (const fixture of fixtures) {
    assert.equal(fixture.candidateSet, fixture.input.candidateSetId, fixture.id);
    assert.ok(fixture.input.topics.length > 0, fixture.id);
    assert.ok(Array.isArray(fixture.input.slots), fixture.id);
    assert.equal(new Set(fixture.input.slots.map(({ slotRef }) => slotRef)).size, fixture.input.slots.length, fixture.id);
    assert.ok(fixture.input.slots.every(({ topicId }) => fixture.input.topics.some((topic) => topic.topicId === topicId)), fixture.id);
    assert.equal(fixture.input.Kmax, Math.min(fixture.input.C, fixture.input.resourceCapacity, 3 * fixture.input.topics.length), fixture.id);
    assert.ok(fixture.input.Kmax >= 0 && fixture.input.Kmax <= 10, fixture.id);
    assert.match(fixture.gold.labelStatus, /^DRAFT/);
    assert.equal(fixture.gold.reviewerApproval, 'PENDING', fixture.id);
  }
  assert.equal(fixtures.find(({ id }) => id === 'B10-time-capacity-boundary').input.Kmax, 0);
  assert.equal(fixtures.find(({ id }) => id === 'B10-time-capacity-boundary').input.slots.length, 0);
  assert.equal(fixtures.find(({ id }) => id === 'N07-partial-plan').input.Kmax, 3);
  const priorityTopic = fixtures.find(({ id }) => id === 'N02-priority-topic-exact');
  assert.ok(priorityTopic.input.topics.some(({ topicId }) => topicId === priorityTopic.gold.relevantTopicIds[0]));
  assert.equal(priorityTopic.gold.acceptanceCriteria.taskCount.max, 'resolved Kmax');
  const weightedPaths = fixtures.find(({ id }) => id === 'N05-subset-twentyfour-topics');
  assert.deepEqual(weightedPaths.gold.acceptanceCriteria.requiredTopicIds, []);
  assert.deepEqual(weightedPaths.gold.acceptanceCriteria.allowedTopicIds, ['topic-24', 'topic-13']);
  assert.equal(fixtures.find(({ id }) => id === 'B06-slot-topic-mismatch').executionClass, 'validator');
});

test('runtime harness uses a 60-second deadline and mock fetch observes abort', async () => {
  const harness = readFileSync(path.join(directory, '../harness.mjs'), 'utf8');
  assert.match(harness, /controller\.abort\(new DOMException\('60-second benchmark deadline', 'TimeoutError'\)\), 60_000\)/);

  const telemetry = { runnerAlive: true, slotIdle: false, gpuUtilization: 68, residentVramMiB: 2151 };
  const controller = new AbortController();
  const mockFetch = (_url, { signal: requestSignal }) => new Promise((resolve, reject) => {
    requestSignal.addEventListener('abort', () => {
      telemetry.slotIdle = true;
      telemetry.gpuUtilization = 0;
      reject(requestSignal.reason);
    }, { once: true });
  });

  const request = mockFetch('synthetic://ollama', { signal: controller.signal });
  controller.abort(new DOMException('mock deadline', 'TimeoutError'));
  await assert.rejects(request, { name: 'TimeoutError' });
  assert.deepEqual(telemetry, { runnerAlive: true, slotIdle: true, gpuUtilization: 0, residentVramMiB: 2151 });
});

test('cancellation collector records timestamps, runner slots, GPU, VRAM and cleanup', async () => {
  let ticks = 0;
  const signal = AbortSignal.abort(new Error('deadline'));
  const report = await collectCancellationTelemetry({
    signal,
    abortRequestedAt: '2026-11-26T00:00:00.000Z',
    runnerPid: 42,
    readSlots: async () => ({ activeSlots: 0, totalSlots: 1 }),
    readGpu: async () => ({ utilizationPct: 0, vramUsedMiB: 2048, vramTotalMiB: 15360 }),
    isProcessAlive: () => true,
    now: () => `2026-11-26T00:00:0${ticks++}.000Z`,
    sleep: async () => {},
    samples: 3,
    intervalMs: 0,
  });

  assert.equal(report.abortRequestedAt, '2026-11-26T00:00:00.000Z');
  assert.equal(report.runnerPid, 42);
  assert.equal(report.runnerAlive, true);
  assert.equal(report.cleanupStatus, 'PASS');
  assert.equal(report.samples[0].slots.activeSlots, 0);
  assert.equal(report.samples[0].gpu.vramUsedMiB, 2048);
  assert.ok(report.cleanupObservedAt);
});

test('runner slots adapter parses mock payload and fails closed on malformed responses', async () => {
  const slots = await readOllamaRunnerSlots(11434, async (url, { signal }) => {
    assert.equal(url, 'http://127.0.0.1:11434/slots');
    assert.ok(signal);
    return { ok: true, json: async () => [{ is_processing: true }, { is_processing: false }] };
  });
  assert.deepEqual(slots, { activeSlots: 1, totalSlots: 2 });
  await assert.rejects(readOllamaRunnerSlots(11434, async () => ({ ok: true, json: async () => ({}) })), /Unsupported Ollama runner slots payload/);
  await assert.rejects(readOllamaRunnerSlots(11434, async () => ({ ok: false, status: 503 })), /HTTP 503/);
});

test('cancellation collector fails closed when any telemetry source is unavailable', async () => {
  const report = await collectCancellationTelemetry({
    signal: AbortSignal.abort(),
    abortRequestedAt: '2026-11-26T00:00:00.000Z',
    runnerPid: 42,
    readSlots: async () => { throw new Error('slots unavailable'); },
    readGpu: async () => ({ utilizationPct: 0, vramUsedMiB: 2048, vramTotalMiB: 15360 }),
    isProcessAlive: () => true,
    now: () => '2026-11-26T00:00:01.000Z',
    sleep: async () => {},
    samples: 2,
    intervalMs: 0,
  });

  assert.equal(report.cleanupStatus, 'UNVERIFIED');
  assert.equal(report.samples[0].slots, null);
});

test('mock timeout and incomplete response remain fail-closed', () => {
  assert.equal(validateOutput('{"tasks":[', { type: 'object', required: ['tasks'], properties: { tasks: { type: 'array', maxItems: 10 } } }).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: Array.from({ length: 58 }, () => ({})) }), {
    type: 'object', required: ['tasks'], properties: { tasks: {
      type: 'array', maxItems: 10, items: { type: 'object', additionalProperties: false, properties: {} },
    } },
  }).valid, false);
});
