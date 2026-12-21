import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AI_TASK_KEYS, getAiTaskDefinition } from './ai-task.registry';
import { AiOutputValidator } from './ai-output.validator';
import { buildProfileBenchmarkFixtures, ProfileBenchmarkFixture } from './profile-benchmark.fixtures';
import {
  assertProfileManifest,
  assertProfileSchemaBytesMatch,
  evaluateProfileCase,
  parseProfileBenchmarkArgs,
  selectProfileBenchmarkRun,
  summarizeProfileRun,
  validateProfileFixtureInputs,
} from './profile-benchmark.runner';
import {
  assertProfileDockerTopology,
  assertExactOllamaVersion,
  assertProfileFileInventory,
  assertProfileManifestDigest,
  buildRuntimeInventoryPython,
  resolveAiModelManifestPath,
} from '../../scripts/benchmark-ai-profile';

const repoRoot = join(__dirname, '../../../..');
const fixtures = buildProfileBenchmarkFixtures();
const validator = new AiOutputValidator();
const manifest = JSON.parse(readFileSync(join(repoRoot,
  'deployment/model-manifest.teacher-structured-evidence-v3-candidate.json'), 'utf8'));
const manifestModelId = `${manifest.modelName}@sha256:${manifest.modelDigest}`;

function outputFor(fixture: ProfileBenchmarkFixture): Record<string, unknown> {
  if (fixture.task === 'STUDENT_LEARNING_ANALYSIS') {
    return { strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['Nhận xét dựa trên dữ liệu.', 'Tiếp tục theo dõi tiến độ.'] };
  }
  if (fixture.task === 'STUDENT_STUDY_PLAN_GENERATION') {
    const topicId = (fixture.input.topics as Array<{ topicId: string }>)[0].topicId;
    return { planTitle: 'Kế hoạch học tập', tasks: [{ title: 'Ôn tập', topicId, goal: 'Luyện tập chủ đề.',
      expectedMinutes: 30, dueDate: '2026-11-20T00:00:00.000Z', priority: 'MEDIUM', reason: null }] };
  }
  if (fixture.task === 'STUDENT_STUDY_PLAN_ADJUSTMENT') {
    const taskId = (fixture.input.todoTasks as Array<{ taskId: string }>)[0].taskId;
    return { changes: [{ taskId, expectedMinutes: 30 }] };
  }
  if (fixture.task === 'TEACHER_CLASS_ANALYSIS') {
    const context = (fixture.input.evidenceCatalog as Array<{ evidenceId: string; kind: string }>).find(({ kind }) => kind === 'CLASS_CONTEXT')!;
    return { taskContractVersion: 'structured-evidence-v1', highlights: [], attentionGroups: [],
      recommendations: [{ action: 'CHECK_CLASS_NEEDS', evidenceIds: [context.evidenceId] }] };
  }
  if (fixture.task === 'ADMIN_FEEDBACK_GROUPING_STAGE1') {
    const feedback = fixture.input.feedback as Array<{ feedbackId: string }>;
    return { issueGroups: [{ title: 'Nhóm phản hồi', summary: 'Tóm tắt phản hồi.', feedbackIds: [feedback[0].feedbackId] }] };
  }
  return { summary: 'Tóm tắt dữ liệu phản hồi.', priorityAreas: ['Theo dõi chủ đề chính.'],
    recommendations: [{ title: 'Rà soát', description: 'Xem xét nhóm phản hồi được cung cấp.' }] };
}

function responseFor(fixture: ProfileBenchmarkFixture, output = outputFor(fixture), overrides: Record<string, unknown> = {}) {
  const definition = getAiTaskDefinition(fixture.task)!;
  return {
    contractVersion: '1.0', requestId: 'request-1', task: fixture.task, output,
    runtime: { modelId: manifestModelId, promptVersion: definition.promptVersion },
    ...overrides,
  };
}

describe('shared six-task profile benchmark runner', () => {
  it('validates every prepared task input against its registered schema pack', () => {
    expect(() => validateProfileFixtureInputs(fixtures)).not.toThrow();
  });

  it('resolves the actual runtime manifest path and rejects a mounted but unused manifest digest', () => {
    expect(resolveAiModelManifestPath(['AI_MODEL_MANIFEST=/app/model-manifest-candidate.json']))
      .toBe('/app/model-manifest-candidate.json');
    expect(resolveAiModelManifestPath([])).toBe('/app/model-manifest.json');
    expect(() => assertProfileManifestDigest('a'.repeat(64), 'b'.repeat(64))).toThrow(/manifest.*hash/i);
  });

  it('binds the runtime localhost port and Ollama network alias to the inspected containers', () => {
    const runtime = { Config: { Env: ['AI_MODEL_MANIFEST=/app/candidate.json', 'OLLAMA_BASE_URL=http://ollama:11434'] },
      NetworkSettings: { Ports: { '8001/tcp': [{ HostIp: '127.0.0.1', HostPort: '8001' }] },
        Networks: { candidate: { Aliases: ['runtime'], IPAddress: '172.20.0.2' } } } };
    const ollama = { Config: { Env: [] }, NetworkSettings: { Ports: {},
      Networks: { candidate: { Aliases: ['ollama'], IPAddress: '172.20.0.3' } } } };
    expect(assertProfileDockerTopology(runtime, ollama, 'http://127.0.0.1:8001')).toMatchObject({
      runtimeHostPort: 8001, ollamaHost: 'ollama', ollamaPort: 11434, sharedNetwork: 'candidate',
    });
    expect(() => assertProfileDockerTopology(runtime, ollama, 'http://127.0.0.1:9000')).toThrow(/port.*runtime/i);
    expect(() => assertProfileDockerTopology({ ...runtime, NetworkSettings: { ...runtime.NetworkSettings,
      Ports: { '8001/tcp': [{ HostIp: '0.0.0.0', HostPort: '8001' }] } } }, ollama, 'http://127.0.0.1:8001'))
      .toThrow(/localhost|loopback|port/i);
    expect(() => assertProfileDockerTopology(runtime, {
      ...ollama, NetworkSettings: { Networks: { candidate: { Aliases: ['other-model'], IPAddress: '172.20.0.3' } } },
    }, 'http://127.0.0.1:8001')).toThrow(/Ollama.*alias/i);
  });

  it('requires exact runtime source/schema file inventory and content hashes', () => {
    expect(() => assertProfileFileInventory([
      { path: 'app/main.py', sha256: 'a' }, { path: 'app/tasks/prompt.txt', sha256: 'b' },
    ], [
      { path: 'app/tasks/prompt.txt', sha256: 'b' }, { path: 'app/main.py', sha256: 'a' },
    ])).not.toThrow();
    expect(() => assertProfileFileInventory([{ path: 'app/main.py', sha256: 'a' }], [
      { path: 'app/main.py', sha256: 'changed' },
    ])).toThrow(/hash/i);
    expect(() => assertProfileFileInventory([{ path: 'app/main.py', sha256: 'a' }], [
      { path: 'app/main.py', sha256: 'a' }, { path: 'app/new.py', sha256: 'b' },
    ])).toThrow(/inventory/i);
  });

  it('requires byte-identical NestJS and runtime schema assets', () => {
    expect(() => assertProfileSchemaBytesMatch('STUDENT_STUDY_PLAN_GENERATION',
      'student-study-plan-generation.input.schema.json', Buffer.from('{"type":"object"}'), Buffer.from('{"type":"object"}'))).not.toThrow();
    expect(() => assertProfileSchemaBytesMatch('TEACHER_CLASS_ANALYSIS',
      'teacher-class-analysis.output.schema.json', Buffer.from('api-schema'), Buffer.from('runtime-schema'))).toThrow(/schema.*mismatch/i);
  });

  it('requires an exact Ollama version token instead of accepting a prefix collision', () => {
    expect(() => assertExactOllamaVersion('ollama version is 0.40.15', '0.40.15')).not.toThrow();
    expect(() => assertExactOllamaVersion('ollama version is 0.40.150', '0.40.15')).toThrow(/version/i);
  });

  it('builds a complete executable Python inventory command that emits JSON', () => {
    const code = buildRuntimeInventoryPython();
    expect(code).toContain('root=pathlib.Path(sys.argv[1])');
    expect(code).toContain('hashlib.sha256(p.read_bytes()).hexdigest()');
    expect(code).toContain('print(json.dumps(sorted(files,key=lambda x:x["path"])))');
  });

  it('parses prepare, manifest, selection, and container options while rejecting duplicate/unknown flags', () => {
    expect(parseProfileBenchmarkArgs(['--', '--prepare-only', '--manifest', 'candidate.json', '--task', AI_TASK_KEYS[0],
      '--case-id', 'one,two', '--runtime-container', 'runtime', '--ollama-container', 'ollama']))
      .toEqual({ prepareOnly: true, manifestPath: 'candidate.json', task: AI_TASK_KEYS[0],
        caseIds: ['one', 'two'], runtimeContainer: 'runtime', ollamaContainer: 'ollama' });
    expect(() => parseProfileBenchmarkArgs(['--task', AI_TASK_KEYS[0], '--task', AI_TASK_KEYS[0]])).toThrow(/duplicate/i);
    expect(() => parseProfileBenchmarkArgs(['--unknown'])).toThrow(/unknown/i);
  });

  it('selects one task/case without changing other task fixtures and rejects unknown IDs', () => {
    const all = selectProfileBenchmarkRun(fixtures, { prepareOnly: false, manifestPath: 'candidate.json',
      task: 'ADMIN_FEEDBACK_GROUPING_STAGE1', caseIds: ['admin-group-01-mixed-tags-ratings'] });
    expect(all.status).toBe('DIAGNOSTIC_ONLY');
    expect(all.fixtures).toHaveLength(1);
    expect(all.fixtures[0].task).toBe('ADMIN_FEEDBACK_GROUPING_STAGE1');
    expect(() => selectProfileBenchmarkRun(fixtures, { prepareOnly: false, manifestPath: 'candidate.json',
      caseIds: ['missing-case'] })).toThrow(/unknown/i);
  });

  it('accepts the exact six-task candidate tuple and rejects prompt or schema-pack drift', () => {
    expect(() => assertProfileManifest(manifest)).not.toThrow();
    expect(() => assertProfileManifest({ ...manifest,
      promptVersions: { ...manifest.promptVersions, STUDENT_LEARNING_ANALYSIS: 'wrong-prompt' } })).toThrow(/STUDENT_LEARNING_ANALYSIS/i);
    expect(() => assertProfileManifest({ ...manifest,
      taskSchemaPacks: { ...manifest.taskSchemaPacks, TEACHER_CLASS_ANALYSIS: 'release1' } })).toThrow(/TEACHER_CLASS_ANALYSIS/i);
  });

  it('validates the official success envelope and correlation before accepting candidate output', () => {
    const fixture = fixtures.find(({ task }) => task === 'ADMIN_FEEDBACK_SUMMARY_STAGE2')!;
    const good = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId,
      response: responseFor(fixture), validator });
    expect(good).toMatchObject({ envelopePass: true, schemaPass: true, semanticPass: true, referenceViolation: false, renderViolation: false });
    expect(good.renderedResult).toMatchObject({ summary: 'Tóm tắt dữ liệu phản hồi.' });

    const badCorrelation = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId,
      response: responseFor(fixture, outputFor(fixture), { requestId: 'wrong-request' }), validator });
    expect(badCorrelation).toMatchObject({ envelopePass: false, protocolViolation: true, schemaPass: false, semanticPass: false, renderedResult: null });
  });

  it('rejects unknown Admin feedback references and captures no rendered result', () => {
    const fixture = fixtures.find(({ task }) => task === 'ADMIN_FEEDBACK_GROUPING_STAGE1')!;
    const response = responseFor(fixture, { issueGroups: [{ title: 'Nhóm', summary: 'Tóm tắt.', feedbackIds: ['foreign-id'] }] });
    const result = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId, response, validator });
    expect(result.semanticPass).toBe(false);
    expect(result.referenceViolation).toBe(true);
    expect(result.renderedResult).toBeNull();
  });

  it('captures malformed Teacher output as a schema failure without crashing reference checks', () => {
    const fixture = fixtures.find(({ task }) => task === 'TEACHER_CLASS_ANALYSIS')!;
    const result = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId,
      response: responseFor(fixture, { taskContractVersion: 'structured-evidence-v1', highlights: 'bad' }), validator });
    expect(result).toMatchObject({ envelopePass: true, schemaPass: false, semanticPass: false, renderedResult: null });
  });

  it('renders Teacher output only after evidence validation and rejects a render reference mismatch', () => {
    const fixture = fixtures.find(({ task }) => task === 'TEACHER_CLASS_ANALYSIS')!;
    const valid = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId,
      response: responseFor(fixture), validator });
    expect(valid).toMatchObject({ schemaPass: true, semanticPass: true, referenceViolation: false, renderViolation: false });
    expect(valid.renderedResult).not.toBeNull();
  });

  it('counts every protocol failure and enforces per-task technical gates before pending manual review', () => {
    const good = { caseId: '', timeout: false, envelopePass: true, protocolViolation: false, schemaPass: true,
      semanticPass: true, referenceViolation: false, renderViolation: false, transportError: null,
      validation: null, candidate: {}, renderedResult: {} };
    const outcomes = fixtures.map((fixture) => ({ ...good, caseId: fixture.caseId }));
    expect(summarizeProfileRun(fixtures, outcomes).status).toBe('PENDING_MANUAL_QUALITY_REVIEW');

    const oneBadEnvelope = outcomes.map((outcome, index) => index === 0
      ? { ...outcome, envelopePass: false, protocolViolation: true, schemaPass: false, semanticPass: false }
      : outcome);
    const failed = summarizeProfileRun(fixtures, oneBadEnvelope);
    expect(failed.status).toBe('TECHNICAL_FAIL');
    expect(failed.metrics.protocolViolations).toBe(1);
    expect(failed.tasks[AI_TASK_KEYS[0]]!.schemaPassCount).toBe(19);
    expect(failed.tasks[AI_TASK_KEYS[0]]!.semanticPassCount).toBe(19);

    const oneTransportFailure = outcomes.map((outcome, index) => index === 0
      ? { ...outcome, envelopePass: false, transportError: 'HTTP_500', schemaPass: false, semanticPass: false }
      : outcome);
    expect(summarizeProfileRun(fixtures, oneTransportFailure).status).toBe('TECHNICAL_FAIL');
  });

  it('keeps focused runs diagnostic-only and transport timeouts failed in the denominator', () => {
    const selected = selectProfileBenchmarkRun(fixtures, { prepareOnly: false, manifestPath: 'candidate.json',
      caseIds: ['student_learning_analysis-normal-01'] });
    const fixture = selected.fixtures[0];
    const timeout = evaluateProfileCase({ fixture, requestId: 'request-1', expectedModelId: manifestModelId,
      response: null, transportError: 'timeout', timeout: true, validator });
    const report = summarizeProfileRun(selected.fixtures, [timeout], selected.status);
    expect(report.status).toBe('DIAGNOSTIC_ONLY');
    expect(report.diagnosticChecksPass).toBe(false);
    expect(report.metrics.timeoutViolations).toBe(1);
    expect(report.tasks[fixture.task]!.caseCount).toBe(1);
  });
});
