import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  allocateOrderedStages,
  classifyOutcome,
  computeCapacityPeriods,
  computeKmax,
  consumeBoundedStream,
  validateSlotSubset,
} from '../src/generation';

const fixturePath = join(__dirname, '../fixtures/synthetic.json');
const fixtures = JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, any>;
const start = '2026-11-01T00:00:00.000Z';

test('computes full and prorated capacity periods from the planning start', () => {
  const periods = computeCapacityPeriods({
    planningStartAt: start,
    targetDeadline: '2026-11-12T00:00:00.000Z',
    availableMinutesPerWeek: 300,
  });
  assert.deepEqual(periods.map(({ budgetMinutes, taskCapacity }) => [budgetMinutes, taskCapacity]), [[300, 2], [171, 1]]);
  assert.equal(periods[1].endAt, '2026-11-12T00:00:00.000Z');
  const insufficient = computeCapacityPeriods({ planningStartAt: start, ...fixtures.insufficientTime });
  assert.equal(insufficient.reduce((sum, period) => sum + period.taskCapacity, 0), 0);
});

test('rejects invalid time inputs and returns zero capacity for a near deadline', () => {
  assert.throws(() => computeCapacityPeriods({ planningStartAt: start, targetDeadline: start, availableMinutesPerWeek: 120 }));
  const periods = computeCapacityPeriods({ planningStartAt: start, targetDeadline: fixtures.nearDeadline.targetDeadline, availableMinutesPerWeek: 90 });
  assert.equal(periods.reduce((sum, period) => sum + period.taskCapacity, 0), 0);
});

test('computes Kmax from cap, resource capacity, and three stages per valid Topic', () => {
  assert.equal(computeKmax(10, 8, 3), 8);
  assert.equal(computeKmax(10, 20, 3), 9);
  assert.equal(computeKmax(10, 0, 24), 0);
  assert.equal(computeKmax(10, 40, 24), 10);
});

test('allocates coverage-first stages over 3, 10, and 24 synthetic Topics', () => {
  for (const key of ['threeTopics', 'tenTopics', 'twentyFourTopics']) {
    const { topics, capacity } = fixtures[key];
    const periods = computeCapacityPeriods({
      planningStartAt: start,
      targetDeadline: '2026-11-15T00:00:00.000Z',
      availableMinutesPerWeek: 1200,
    });
    const slots = allocateOrderedStages(topics, periods, Math.min(10, capacity, 3 * topics.length));
    assert.ok(slots.length <= 10);
    assert.equal(new Set(slots.map((slot) => slot.slotRef)).size, slots.length);
    assert.ok(slots.every((slot) => slot.expectedMinutes === 120));
    for (const period of periods) {
      const periodSlots = slots.filter((slot) => slot.periodStartAt === period.startAt);
      assert.ok(periodSlots.length * 120 <= period.budgetMinutes);
      assert.ok(periodSlots.every((slot) => slot.dueAt >= period.startAt && slot.dueAt <= period.endAt));
    }
  }
});

test('preserves a relevant GOOD Topic and accepts a valid partial plan', () => {
  const topics = fixtures.goodTopic.topics;
  const periods = computeCapacityPeriods({ planningStartAt: start, targetDeadline: '2026-11-15T00:00:00.000Z', availableMinutesPerWeek: 1200 });
  const slots = allocateOrderedStages(topics, periods, 6);
  const goodSlot = slots.find((slot) => slot.topicId === 'topic-good' && slot.stage === 'NẮM');
  if (!goodSlot) throw new Error('GOOD topic slot missing');
  const result = validateSlotSubset({ planTitle: 'Luyện cây nhị phân', tasks: [{ ...goodTask(goodSlot), slotRef: goodSlot.slotRef }] }, slots, topics);
  assert.equal(result.valid, true);
  assert.equal(classifyOutcome(6, result), 'PARTIAL');
});

test('accepts every task count from zero through Kmax and rejects counts above Kmax', () => {
  const topics = fixtures.goodTopic.topics;
  const periods = computeCapacityPeriods({ planningStartAt: start, targetDeadline: '2026-11-15T00:00:00.000Z', availableMinutesPerWeek: 1200 });
  const kmax = 2;
  const slots = allocateOrderedStages(topics, periods, kmax);
  for (let count = 0; count <= kmax; count += 1) {
    const tasks = slots.slice(0, count).map((slot) => goodTask(slot));
    const result = validateSlotSubset({ planTitle: 'Kế hoạch', tasks }, slots, topics);
    assert.equal(result.valid, true);
    assert.ok(result.tasks.length >= 0 && result.tasks.length <= kmax);
    assert.notEqual(classifyOutcome(kmax, result), 'REJECT');
  }
  assert.equal(validateSlotSubset({ planTitle: 'Kế hoạch', tasks: Array.from({ length: kmax + 1 }, () => goodTask(slots[0])) }, slots, topics).valid, false);
});

test('rejects duplicate, unknown, wrong-topic, out-of-order, and malformed slot output', () => {
  const { topics } = fixtures.goodTopic;
  const periods = computeCapacityPeriods({ planningStartAt: start, targetDeadline: '2026-11-15T00:00:00.000Z', availableMinutesPerWeek: 1200 });
  const slots = allocateOrderedStages(topics, periods, 6);
  const learn = slots.find((slot) => slot.topicId === 'topic-good' && slot.stage === 'NẮM')!;
  const practice = slots.find((slot) => slot.topicId === 'topic-good' && slot.stage === 'THỰC HÀNH')!;
  const payload = (tasks: unknown) => ({ planTitle: 'Kế hoạch', tasks });

  assert.equal(validateSlotSubset(payload([goodTask(learn), goodTask(learn)]), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload([goodTask({ ...learn, slotRef: 'unknown' })]), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload([goodTask({ ...learn, topicId: 'topic-other' })]), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload([{ ...goodTask(practice), slotRef: practice.slotRef }]), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload([
    { ...goodTask(learn), slotRef: learn.slotRef },
    { ...goodTask(practice), slotRef: practice.slotRef },
  ]), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload([{ ...goodTask(learn), slotRef: learn.slotRef }, { ...goodTask(practice), slotRef: practice.slotRef }]), slots, topics).errors.includes('duplicate_task_content'), true);
  assert.equal(validateSlotSubset('{"tasks":[', slots, topics).valid, false);
  assert.equal(classifyOutcome(6, validateSlotSubset('{"tasks":[', slots, topics)), 'REJECT');
});

test('rejects invalid Topic references, strings beyond proposed bounds, duplicates, and bad slot duration', () => {
  const topics = fixtures.goodTopic.topics;
  const periods = computeCapacityPeriods({ planningStartAt: start, targetDeadline: '2026-11-15T00:00:00.000Z', availableMinutesPerWeek: 1200 });
  const slots = allocateOrderedStages(topics, periods, 6);
  const slot = slots[0];
  const payload = (task: unknown) => ({ planTitle: 'Kế hoạch', tasks: [task] });
  assert.equal(validateSlotSubset(payload(goodTask({ ...slot, topicId: 'missing-topic' })), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload({ ...goodTask(slot), title: 'x'.repeat(81) }), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload({ ...goodTask(slot), goal: 'x'.repeat(141) }), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload({ ...goodTask(slot), reason: 'x'.repeat(121) }), slots, topics).valid, false);
  assert.equal(validateSlotSubset(payload(goodTask(slot)), slots, [{ ...topics[0], id: '' }, ...topics.slice(1)]).valid, false);
  assert.equal(validateSlotSubset(payload(goodTask(slot)), [{ ...slot, expectedMinutes: 119 }, ...slots.slice(1)], topics).valid, false);
  assert.equal(validateSlotSubset(payload(goodTask(slot)), slots, topics).valid, true);
});

test('classifies no-capacity, no-match, partial, full, and invalid outcomes', () => {
  assert.equal(classifyOutcome(0, { valid: true, tasks: [] }), 'NO_CAPACITY');
  assert.equal(classifyOutcome(4, { valid: true, tasks: [] }), 'NO_MATCH');
  assert.equal(classifyOutcome(4, { valid: true, tasks: Array.from({ length: fixtures.partialPlan.taskCount }, () => ({})) }), fixtures.partialPlan.expectedOutcome);
  assert.equal(classifyOutcome(2, { valid: true, tasks: [{}, {}] }), 'READY');
  assert.equal(classifyOutcome(2, { valid: false, tasks: [] }), 'REJECT');
});

test('fails closed for 58 tasks, an infinite stream, and a stalled stream', async () => {
  const runaway = JSON.stringify({ planTitle: 'B2', tasks: Array.from({ length: 58 }, (_, index) => ({ title: `Task ${index}` })) });
  await assert.rejects(consumeBoundedStream(chunks(runaway), { maxBytes: 1024, timeoutMs: 1000 }), /output limit/);
  await assert.rejects(consumeBoundedStream(infiniteChunks(), { maxBytes: 64, timeoutMs: 1000 }), /output limit/);
  await assert.rejects(consumeBoundedStream(stalledStream(), { maxBytes: 64, timeoutMs: 10 }), /timeout/);
});

function goodTask(slot: { slotRef: string; topicId: string; stage: string }) {
  return {
    slotRef: slot.slotRef,
    topicId: slot.topicId,
    stage: slot.stage,
    title: 'Tự trace DFS trên đồ thị mới',
    goal: 'Tự viết thứ tự thăm và đối chiếu với đồ thị mẫu.',
    reason: null,
  };
}

async function* chunks(value: string) {
  yield value;
}

async function* infiniteChunks(): AsyncGenerator<string> {
  while (true) yield 'x';
}

async function* stalledStream(): AsyncGenerator<string> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  yield '{}';
}
