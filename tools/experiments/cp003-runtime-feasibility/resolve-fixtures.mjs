/* global URL, process */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const inventory = JSON.parse(await readFile(new URL('./benchmark-fixtures.json', import.meta.url), 'utf8'));

export function resolveFixtures(source = inventory) {
  return source.fixtures.map((fixture) => {
    const candidateSet = source.candidateSets[fixture.input.candidateSetId];
    if (!candidateSet) throw new Error(`Unknown candidate set: ${fixture.input.candidateSetId}`);
    const start = Date.parse(fixture.input.planningStartAt);
    const deadline = Date.parse(fixture.input.targetDeadline);
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const capacityPeriods = [];
    for (let periodStart = start; periodStart < deadline;) {
      const periodEnd = Math.min(periodStart + weekMs, deadline);
      const budgetMinutes = Math.floor(fixture.input.availableMinutesPerWeek * (periodEnd - periodStart) / weekMs);
      capacityPeriods.push({ budgetMinutes, taskCapacity: Math.floor(budgetMinutes / fixture.input.Q) });
      periodStart = periodEnd;
    }
    const resourceCapacity = capacityPeriods.reduce((total, period) => total + period.taskCapacity, 0);
    const Kmax = Math.min(fixture.input.C, resourceCapacity, fixture.input.maxStagesPerTopic * candidateSet.topics.length);
    return { ...fixture, input: { ...fixture.input, topics: candidateSet.topics, candidateSlots: candidateSet.slots, slots: Kmax === 0 ? [] : candidateSet.slots, capacityPeriods, resourceCapacity, Kmax } };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${JSON.stringify(resolveFixtures(), null, 2)}\n`);
}
