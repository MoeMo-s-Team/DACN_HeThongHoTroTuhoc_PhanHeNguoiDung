import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { Prisma } from '@prisma/client';
import { AI_TASK_KEYS, getAiTaskDefinition } from './ai-task.registry';
import { buildProfileBenchmarkFixtures } from './profile-benchmark.fixtures';
import { readAnalysisContext } from '../admin/admin-analysis-context';
import { adaptTeacherCorpusCase, parseTeacherStructuredCorpus } from '../../scripts/teacher-structured-corpus-adapter';
import { buildStudentAiBenchmarkFixtures } from './student-ai-benchmark.fixtures';

const repoRoot = join(__dirname, '../../../..');

describe('six-task profile benchmark fixtures', () => {
  it('builds 20 unique deterministic schema-valid fixtures per registered task with a 10/10 split', () => {
    const fixtures = buildProfileBenchmarkFixtures();
    const repeated = buildProfileBenchmarkFixtures();

    expect(fixtures.map(({ task }) => task).filter((task, index, all) => index === 0 || task !== all[index - 1]))
      .toEqual([...AI_TASK_KEYS]);
    expect(fixtures).toHaveLength(120);
    expect(repeated).toEqual(fixtures);

    const ajv = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
    addFormats(ajv);
    for (const task of AI_TASK_KEYS) {
      const cases = fixtures.filter((fixture) => fixture.task === task);
      expect(cases).toHaveLength(20);
      expect(new Set(cases.map(({ caseId }) => caseId)).size).toBe(20);
      expect(cases.filter(({ kind }) => kind === 'normal')).toHaveLength(10);
      expect(cases.filter(({ kind }) => kind === 'boundary')).toHaveLength(10);
      const definition = getAiTaskDefinition(task)!;
      const schemaPath = join(repoRoot, 'apps/api/src/ai/schemas', definition.schemaPackVersion, definition.inputSchema);
      const validate = ajv.compile(JSON.parse(readFileSync(schemaPath, 'utf8')));
      expect(cases.every(({ input }) => validate(input))).toBe(true);
    }
  });

  it('adapts existing Student and Teacher sources without changing their backend-defined inputs', () => {
    const fixtures = buildProfileBenchmarkFixtures();
    for (const task of AI_TASK_KEYS.slice(0, 3)) {
      expect(fixtures.filter((item) => item.task === task).map(({ input }) => input))
        .toEqual(buildStudentAiBenchmarkFixtures(task).map(({ input }) => input));
    }

    const teacher = parseTeacherStructuredCorpus(readFileSync(
      join(repoRoot, 'ai/benchmark/teacher/teacher-class-analysis-cases-v2.jsonl'), 'utf8'));
    expect(fixtures.filter((item) => item.task === 'TEACHER_CLASS_ANALYSIS').map(({ input }) => input))
      .toEqual(teacher.map((item) => adaptTeacherCorpusCase(item).input));
  });

  it('covers the required Admin scenario diversity and valid Stage 2 dataset projection', () => {
    const fixtures = buildProfileBenchmarkFixtures();
    const stage1 = fixtures.filter(({ task }) => task === 'ADMIN_FEEDBACK_GROUPING_STAGE1');
    const stage2 = fixtures.filter(({ task }) => task === 'ADMIN_FEEDBACK_SUMMARY_STAGE2');
    const requiredFocuses = [
      'mixed tags and ratings', 'sparse feedback', 'empty groups', 'many groups',
      'long feedback text', 'conflicting themes', 'prompt injection',
    ];
    for (const focus of requiredFocuses) {
      expect(stage1.some((item) => item.focus.includes(focus)) || stage2.some((item) => item.focus.includes(focus)))
        .toBe(true);
    }

    for (const fixture of stage2) {
      const input = fixture.input as {
        feedback: Array<{ feedbackId: string; tag: string }>;
        totalFeedback: number;
        tagStatistics: Record<string, number>;
        issueGroups: Array<{ title: string; summary: string; feedbackIds: string[]; count: number }>;
      };
      expect(input.totalFeedback).toBe(input.feedback.length);
      expect(Object.values(input.tagStatistics).reduce((sum, count) => sum + count, 0)).toBe(input.totalFeedback);
      for (const [tag, count] of Object.entries(input.tagStatistics)) {
        expect(count).toBe(input.feedback.filter((item) => item.tag === tag).length);
      }
      const knownIds = new Set(input.feedback.map(({ feedbackId }) => feedbackId));
      const groupedIds = input.issueGroups.flatMap((group) => group.feedbackIds);
      expect(input.issueGroups.every((group) => group.count === group.feedbackIds.length && group.count > 0)).toBe(true);
      expect(groupedIds.every((id) => knownIds.has(id))).toBe(true);
      expect(new Set(groupedIds).size).toBe(groupedIds.length);

      const analysis = {
        inputSnapshot: {
          filter: {},
          feedbackIds: input.feedback.map(({ feedbackId }) => feedbackId),
          totalFeedback: input.totalFeedback,
          tagStatistics: input.tagStatistics,
        },
        analysisResult: {
          issueGroups: input.issueGroups,
          summary: 'Tóm tắt tham chiếu.',
          priorityAreas: [],
          recommendations: [],
        },
      } as unknown as Prisma.JsonValue;
      expect(readAnalysisContext(analysis)).not.toBeNull();
    }
    expect(stage2.some(({ input }) => (input.issueGroups as unknown[]).length === 0)).toBe(true);
  });
});
