export const Q = 120;
export const C = 10;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const stages = ['NẮM', 'THỰC HÀNH', 'TỰ KIỂM TRA'] as const;

export type Topic = { id: string; name: string; classification?: string };
export type CapacityPeriod = {
  startAt: string;
  endAt: string;
  budgetMinutes: number;
  taskCapacity: number;
};
export type Slot = {
  slotRef: string;
  topicId: string;
  stage: (typeof stages)[number];
  periodIndex: number;
  periodStartAt: string;
  periodEndAt: string;
  expectedMinutes: number;
  dueAt: string;
};
export type ValidatedTask = {
  slotRef: string;
  topicId: string;
  stage: string;
  title: string;
  goal: string;
  reason: string | null;
};
export type ValidationResult = { valid: boolean; errors: string[]; tasks: ValidatedTask[] };

export function computeCapacityPeriods(input: {
  planningStartAt: string;
  targetDeadline: string;
  availableMinutesPerWeek: number;
}): CapacityPeriod[] {
  const start = Date.parse(input.planningStartAt);
  const deadline = Date.parse(input.targetDeadline);
  if (!Number.isFinite(start) || !Number.isFinite(deadline) || deadline <= start) throw new Error('Invalid planning window');
  if (!Number.isSafeInteger(input.availableMinutesPerWeek) || input.availableMinutesPerWeek < 0) throw new Error('Invalid weekly availability');

  const periods: CapacityPeriod[] = [];
  for (let periodStart = start; periodStart < deadline;) {
    const periodEnd = Math.min(periodStart + WEEK_MS, deadline);
    const budgetMinutes = Math.floor(input.availableMinutesPerWeek * (periodEnd - periodStart) / WEEK_MS);
    periods.push({
      startAt: new Date(periodStart).toISOString(),
      endAt: new Date(periodEnd).toISOString(),
      budgetMinutes,
      taskCapacity: Math.floor(budgetMinutes / Q),
    });
    periodStart = periodEnd;
  }
  return periods;
}

export function computeKmax(cap: number, resourceCapacity: number, topicCount: number): number {
  for (const value of [cap, resourceCapacity, topicCount]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Kmax inputs must be non-negative integers');
  }
  return Math.min(cap, resourceCapacity, 3 * topicCount);
}

export function allocateOrderedStages(topics: Topic[], periods: CapacityPeriod[], kmax: number): Slot[] {
  validateTopics(topics);
  if (!Number.isSafeInteger(kmax) || kmax < 0 || kmax > 3 * topics.length) throw new Error('Invalid Kmax');

  const candidates = stages.flatMap((stage) => topics.map((topic) => ({ stage, topicId: topic.id })));
  const slots: Slot[] = [];
  let candidateIndex = 0;
  for (const [periodIndex, period] of periods.entries()) {
    validatePeriod(period);
    for (let count = 0; count < period.taskCapacity && slots.length < kmax; count += 1) {
      const candidate = candidates[candidateIndex++];
      if (!candidate) throw new Error('Kmax exceeds stage capacity');
      slots.push({
        slotRef: `slot-${String(slots.length + 1).padStart(3, '0')}`,
        ...candidate,
        periodIndex,
        periodStartAt: period.startAt,
        periodEndAt: period.endAt,
        expectedMinutes: Q,
        dueAt: period.endAt,
      });
    }
  }
  if (slots.length !== kmax) throw new Error('Kmax exceeds period capacity');
  return slots;
}

export function validateSlotSubset(raw: unknown, slots: Slot[], topics: Topic[]): ValidationResult {
  const errors: string[] = [];
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      return { valid: false, errors: ['invalid_json'], tasks: [] };
    }
  }

  validateTopics(topics, errors);
  const topicIds = new Set(topics.map((topic) => topic.id));
  const slotByRef = new Map<string, Slot>();
  for (const slot of slots) {
    if (!slot.slotRef || slotByRef.has(slot.slotRef)) errors.push('invalid_or_duplicate_allocated_slot_ref');
    slotByRef.set(slot.slotRef, slot);
    if (!topicIds.has(slot.topicId)) errors.push('allocated_slot_topic_unknown');
    if (!stages.includes(slot.stage)) errors.push('allocated_slot_stage_invalid');
    if (slot.expectedMinutes !== Q) errors.push('allocated_slot_duration_invalid');
    try {
      validatePeriod({ startAt: slot.periodStartAt, endAt: slot.periodEndAt, budgetMinutes: Q, taskCapacity: 1 });
      if (Date.parse(slot.dueAt) < Date.parse(slot.periodStartAt) || Date.parse(slot.dueAt) > Date.parse(slot.periodEndAt)) errors.push('allocated_slot_due_date_invalid');
    } catch {
      errors.push('allocated_slot_period_invalid');
    }
  }

  if (!isRecord(value) || !hasOnlyKeys(value, ['planTitle', 'tasks'])) {
    return { valid: false, errors: [...errors, 'invalid_output_shape'], tasks: [] };
  }
  if (!boundedString(value.planTitle, 1, 80)) errors.push('plan_title_invalid');
  if (!Array.isArray(value.tasks) || value.tasks.length > slots.length) return { valid: false, errors: [...errors, 'tasks_invalid_or_excess'], tasks: [] };

  const tasks: ValidatedTask[] = [];
  const seenSlots = new Set<string>();
  const seenTopicStages = new Set<string>();
  const seenContent = new Set<string>();
  const stagesByTopic = new Map<string, number[]>();
  for (const task of value.tasks) {
    if (!isRecord(task) || !hasOnlyKeys(task, ['slotRef', 'topicId', 'stage', 'title', 'goal', 'reason'])) {
      errors.push('invalid_task_shape');
      continue;
    }
    if (typeof task.slotRef !== 'string' || seenSlots.has(task.slotRef)) errors.push('slot_ref_missing_or_duplicate');
    if (typeof task.slotRef === 'string') seenSlots.add(task.slotRef);
    const slot = typeof task.slotRef === 'string' ? slotByRef.get(task.slotRef) : undefined;
    if (!slot) errors.push('slot_ref_unknown');
    if (typeof task.topicId !== 'string' || !topicIds.has(task.topicId)) errors.push('topic_unknown');
    if (!slot || task.topicId !== slot.topicId || task.stage !== slot.stage) errors.push('slot_mapping_mismatch');
    if (typeof task.stage !== 'string' || !stages.includes(task.stage as (typeof stages)[number])) errors.push('stage_invalid');
    if (!boundedString(task.title, 1, 80)) errors.push('title_invalid');
    if (!boundedString(task.goal, 1, 140)) errors.push('goal_invalid');
    if (task.reason !== null && !boundedString(task.reason, 1, 120)) errors.push('reason_invalid');

    if (slot && typeof task.topicId === 'string' && typeof task.stage === 'string') {
      const topicStage = `${task.topicId}:${task.stage}`;
      if (seenTopicStages.has(topicStage)) errors.push('topic_stage_duplicate');
      seenTopicStages.add(topicStage);
      const stageIndex = stages.indexOf(task.stage as (typeof stages)[number]);
      stagesByTopic.set(task.topicId, [...(stagesByTopic.get(task.topicId) ?? []), stageIndex]);
    }
    if (typeof task.topicId === 'string' && typeof task.title === 'string' && typeof task.goal === 'string') {
      const content = `${task.topicId}:${normalize(task.title)}:${normalize(task.goal)}`;
      if (seenContent.has(content)) errors.push('duplicate_task_content');
      seenContent.add(content);
    }
    if (typeof task.slotRef === 'string' && typeof task.topicId === 'string' && typeof task.stage === 'string'
      && typeof task.title === 'string' && typeof task.goal === 'string'
      && (task.reason === null || typeof task.reason === 'string')) {
      tasks.push({ slotRef: task.slotRef, topicId: task.topicId, stage: task.stage, title: task.title, goal: task.goal, reason: task.reason });
    }
  }

  for (const selectedStages of stagesByTopic.values()) {
    const ordered = [...selectedStages].sort((left, right) => left - right);
    if (ordered.some((stageIndex, index) => stageIndex !== index)) errors.push('stage_dependency_violation');
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)], tasks };
}

export function classifyOutcome(kmax: number, result: { valid: boolean; tasks: unknown[] }): 'NO_CAPACITY' | 'REJECT' | 'NO_MATCH' | 'PARTIAL' | 'READY' {
  if (!Number.isSafeInteger(kmax) || kmax < 0) return 'REJECT';
  if (kmax === 0) return 'NO_CAPACITY';
  if (!result.valid) return 'REJECT';
  if (result.tasks.length === 0) return 'NO_MATCH';
  if (result.tasks.length < kmax) return 'PARTIAL';
  if (result.tasks.length === kmax) return 'READY';
  return 'REJECT';
}

export async function consumeBoundedStream(
  stream: AsyncIterable<string>,
  limits: { maxBytes: number; timeoutMs: number },
): Promise<string> {
  if (!Number.isSafeInteger(limits.maxBytes) || limits.maxBytes < 1 || !Number.isFinite(limits.timeoutMs) || limits.timeoutMs <= 0) {
    throw new Error('Invalid stream limits');
  }
  const iterator = stream[Symbol.asyncIterator]();
  const deadline = performance.now() + limits.timeoutMs;
  let output = '';
  let bytes = 0;
  let complete = false;
  try {
    while (true) {
      const remaining = deadline - performance.now();
      if (remaining <= 0) throw new Error('Generation timeout');
      let timer: ReturnType<typeof setTimeout> | undefined;
      const next = await Promise.race([
        iterator.next(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Generation timeout')), remaining);
        }),
      ]).finally(() => clearTimeout(timer));
      if (next.done) {
        complete = true;
        return output;
      }
      const chunkBytes = new TextEncoder().encode(next.value).byteLength;
      if (bytes + chunkBytes > limits.maxBytes) throw new Error('Generation output limit exceeded');
      bytes += chunkBytes;
      output += next.value;
    }
  } finally {
    if (!complete && iterator.return) void iterator.return();
  }
}

function validateTopics(topics: Topic[], errors?: string[]): void {
  const found: string[] = [];
  const ids = new Set<string>();
  if (!Array.isArray(topics)) found.push('topics_invalid');
  else for (const topic of topics) {
    if (!isRecord(topic) || !boundedString(topic.id, 1, Number.MAX_SAFE_INTEGER) || !boundedString(topic.name, 1, Number.MAX_SAFE_INTEGER)) {
      found.push('topic_invalid');
      continue;
    }
    if (ids.has(topic.id)) found.push('topic_id_duplicate');
    ids.add(topic.id);
    if (topic.classification !== undefined && !['GOOD', 'PRIORITY', 'NEEDS_REINFORCEMENT'].includes(topic.classification)) found.push('topic_classification_invalid');
  }
  if (errors) errors.push(...found);
  else if (found.length) throw new Error(found.join(','));
}

function validatePeriod(period: CapacityPeriod): void {
  const start = Date.parse(period.startAt);
  const end = Date.parse(period.endAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !Number.isSafeInteger(period.budgetMinutes) || period.budgetMinutes < 0
    || !Number.isSafeInteger(period.taskCapacity) || period.taskCapacity < 0 || period.taskCapacity * Q > period.budgetMinutes) {
    throw new Error('Invalid capacity period');
  }
}

function boundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && [...value.trim()].length >= min && [...value].length <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key)) && keys.every((key) => key in value);
}

function normalize(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}
