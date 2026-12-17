import {
  evaluateTeacherScreen,
  evaluateTeacherDiagnostic,
  findTeacherContentRegressionFindings,
  findTeacherReferenceBoundaryViolation,
  getTeacherRunStatus,
  isTeacherInferenceTimeout,
  parseBenchmarkArgs,
  parseCaseIdSelection,
  selectCorpusCases,
} from '../../scripts/benchmark-teacher-ai';

describe('isTeacherInferenceTimeout', () => {
  it('recognizes both the adapter timeout and the client deadline', () => {
    expect(isTeacherInferenceTimeout(504)).toBe(true);
    expect(isTeacherInferenceTimeout(null, { code: 'INFERENCE_TIMEOUT' })).toBe(true);
  });

  it('returns false for other HTTP statuses or unexpected thrown values', () => {
    expect(isTeacherInferenceTimeout(500)).toBe(false);
    expect(isTeacherInferenceTimeout(null, { code: 'ECONNRESET' })).toBe(false);
    expect(isTeacherInferenceTimeout(null, 'INFERENCE_TIMEOUT')).toBe(false);
    expect(isTeacherInferenceTimeout(null, null)).toBe(false);
  });
});

const passingCase = {
  timeout: false,
  schemaPass: true,
  semanticPass: true,
  referenceBoundaryViolation: false,
};

describe('evaluateTeacherScreen', () => {
  it('requires 20 cases, no timeouts, at least 95% schema/semantic pass, and zero reference violations', () => {
    const cases = Array.from({ length: 20 }, () => ({ ...passingCase }));
    cases[0].schemaPass = false;
    cases[1].semanticPass = false;

    expect(evaluateTeacherScreen(cases)).toMatchObject({
      caseCount: 20,
      timeoutViolations: 0,
      schemaPassRate: 0.95,
      semanticPassRate: 0.95,
      referenceBoundaryViolations: 0,
      technicalChecksPass: true,
    });
  });

  it('fails technical screening for a timeout or reference-boundary violation', () => {
    const cases = Array.from({ length: 20 }, () => ({ ...passingCase }));
    cases[0].timeout = true;
    cases[1].referenceBoundaryViolation = true;

    expect(evaluateTeacherScreen(cases)).toMatchObject({
      timeoutViolations: 1,
      referenceBoundaryViolations: 1,
      technicalChecksPass: false,
    });
  });

  it('does not pass an incomplete fixture set', () => {
    expect(evaluateTeacherScreen(Array.from({ length: 19 }, () => ({ ...passingCase }))))
      .toMatchObject({ caseCount: 19, technicalChecksPass: false });
  });
});

describe('evaluateTeacherDiagnostic', () => {
  it('checks technical quality without applying the full-screen 20-case fixture gate', () => {
    expect(evaluateTeacherDiagnostic([{ ...passingCase }])).toMatchObject({
      caseCount: 1,
      technicalChecksPass: false,
      diagnosticChecksPass: true,
    });
    expect(evaluateTeacherDiagnostic([{ ...passingCase, referenceBoundaryViolation: true }]))
      .toMatchObject({ diagnosticChecksPass: false });
  });

  it('fails representative diagnostics when content regression checks find a known error', () => {
    expect(evaluateTeacherDiagnostic([{ ...passingCase, contentRegressionFindings: ['PROGRESS_MISSTATED_AS_SCORE'] }]))
      .toMatchObject({ diagnosticChecksPass: false });
  });
});

describe('Teacher benchmark case selection', () => {
  const corpus = [
    { caseId: 'teacher-01', group: 'typical', focus: 'one', input: {} },
    { caseId: 'teacher-02', group: 'boundary', focus: 'two', input: {} },
    { caseId: 'teacher-03', group: 'boundary', focus: 'three', input: {} },
  ];

  it('supports repeatable and comma-separated case IDs', () => {
    expect(parseCaseIdSelection(['--case-id', 'teacher-01', '--case-id', 'teacher-02,teacher-03']))
      .toEqual(['teacher-01', 'teacher-02', 'teacher-03']);
    expect(parseCaseIdSelection(['--', '--case-id', 'teacher-01'])).toEqual(['teacher-01']);
    expect(parseCaseIdSelection([])).toBeUndefined();
  });

  it('rejects unknown flags, missing values, duplicate and unknown case IDs', () => {
    expect(() => parseCaseIdSelection(['--unknown'])).toThrow('Unknown option');
    expect(() => parseCaseIdSelection(['--case-id'])).toThrow('requires at least one caseId');
    expect(() => parseCaseIdSelection(['--case-id', 'teacher-01,teacher-01'])).toThrow('Duplicate caseId');
    expect(() => selectCorpusCases(corpus, ['teacher-99'])).toThrow('Unknown caseId');
  });

  it('selects requested cases in corpus order', () => {
    expect(selectCorpusCases(corpus, ['teacher-03', 'teacher-01']).map(({ caseId }) => caseId))
      .toEqual(['teacher-01', 'teacher-03']);
  });

  it('labels selected-case runs diagnostic even if their metrics happen to pass', () => {
    expect(getTeacherRunStatus(['teacher-01'], true)).toBe('DIAGNOSTIC_ONLY');
    expect(getTeacherRunStatus(undefined, true)).toBe('PENDING_MANUAL_QUALITY_REVIEW');
    expect(getTeacherRunStatus(undefined, false)).toBe('TECHNICAL_SCREEN_FAILED');
  });
});

describe('Teacher benchmark arguments', () => {
  it('keeps the default manifest and accepts an explicit manifest with selected cases', () => {
    expect(parseBenchmarkArgs([])).toEqual({
      caseIds: undefined,
      manifestPath: 'deployment/model-manifest.json',
    });
    expect(parseBenchmarkArgs([
      '--manifest', 'deployment/model-manifest-t4.json',
      '--case-id', 'teacher-01',
      '--case-id', 'teacher-06,teacher-15',
    ])).toEqual({
      caseIds: ['teacher-01', 'teacher-06', 'teacher-15'],
      manifestPath: 'deployment/model-manifest-t4.json',
    });
  });

  it('rejects missing manifest paths, duplicate manifests, and unknown options', () => {
    expect(() => parseBenchmarkArgs(['--manifest'])).toThrow('--manifest requires a path');
    expect(() => parseBenchmarkArgs(['--manifest', 'a.json', '--manifest', 'b.json']))
      .toThrow('can only be specified once');
    expect(() => parseBenchmarkArgs(['--other'])).toThrow('Unknown option');
  });
});

describe('findTeacherReferenceBoundaryViolation', () => {
  const input = {
    topicAverageScores: [{ topic: { id: 'weak-topic' }, weakTopic: true }],
    needsAttentionStudents: [{ studentId: 'attention-student' }],
    progressWarnings: [{ studentId: 'progress-student' }],
  };

  it('flags a topic outside the backend weak-topic allowlist', () => {
    expect(findTeacherReferenceBoundaryViolation(input, {
      weakTopics: [{ topicId: 'other-topic' }], progressIssues: [], attentionGroups: [],
    })).toBe(true);
  });

  it('flags unknown student references and duplicate IDs in a group', () => {
    expect(findTeacherReferenceBoundaryViolation(input, {
      weakTopics: [], progressIssues: [{ studentId: 'other-student' }], attentionGroups: [],
    })).toBe(true);
    expect(findTeacherReferenceBoundaryViolation(input, {
      weakTopics: [], progressIssues: [], attentionGroups: [{ studentIds: ['attention-student', 'attention-student'] }],
    })).toBe(true);
  });
});

describe('findTeacherContentRegressionFindings', () => {
  const classAverageGroupOutput = (title: string) => ({
    summary: 'Class analysis.', weakTopics: [], progressIssues: [], recommendations: [],
    attentionGroups: [{
      title,
      studentIds: ['student-a'],
      description: 'This student has an average score below 60.',
    }],
  });

  it.each([
    ['at or above the threshold', 66.8, true],
    ['unavailable', null, true],
    ['below the threshold', 58.2, false],
  ])('checks a class-average claim when the class average is %s', (_label, classAverageScore, shouldFlag) => {
    const findings = findTeacherContentRegressionFindings({
      classAverageScore,
      needsAttentionStudents: [{ studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
      progressWarnings: [],
    }, classAverageGroupOutput('Điểm trung bình lớp dưới 60'));

    if (shouldFlag) expect(findings).toContain('CLASS_AVERAGE_CLAIM_MISMATCH');
    else expect(findings).not.toContain('CLASS_AVERAGE_CLAIM_MISMATCH');
  });

  it('accepts a student-specific low-average claim when the class average is above 60', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 66.8,
      needsAttentionStudents: [{ studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
      progressWarnings: [],
    }, classAverageGroupOutput('Student average below 60')))
      .not.toContain('CLASS_AVERAGE_CLAIM_MISMATCH');
  });

  it('flags individual score and progress claims copied from class-level aggregates', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 84.6,
      classCompletionRate: 92,
      studentCount: 28,
      needsAttentionStudents: [],
      progressWarnings: [],
    }, {
      summary: 'Học sinh trong lớp đều đạt điểm trung bình trên 60 và tiến độ hoàn thành bài tập tốt.',
      weakTopics: [], progressIssues: [], attentionGroups: [], recommendations: [],
    })).toEqual(expect.arrayContaining([
      'STUDENT_SCORE_INFERRED_FROM_CLASS_AVERAGE',
      'STUDENT_PROGRESS_INFERRED_FROM_CLASS_COMPLETION',
    ]));
  });

  it('flags a student score claim above 60 that is inferred from the class mean', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 74.8,
      studentCount: 11,
      needsAttentionStudents: [],
      progressWarnings: [],
    }, {
      summary: 'Học sinh có điểm trung bình trên 60.',
      weakTopics: [], progressIssues: [], attentionGroups: [], recommendations: [],
    })).toContain('STUDENT_SCORE_INFERRED_FROM_CLASS_AVERAGE');
  });

  it('accepts class-only metrics and a one-student overdue statement supported by a total of one task', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 84.6,
      classCompletionRate: 92,
      overdueTaskCount: 1,
      needsAttentionStudents: [],
      progressWarnings: [],
    }, {
      summary: 'Class average is 84.6 and class completion is 92%. One student has overdue work.',
      weakTopics: [], progressIssues: [], attentionGroups: [], recommendations: [],
    })).toEqual([]);
  });

  const classCompletionClaimOutput = (summary: string) => ({
    summary, weakTopics: [], progressIssues: [], attentionGroups: [], recommendations: [],
  });

  it.each([
    ['at or above 50', 55, true],
    ['unavailable', null, true],
    ['below 50', 42, false],
  ])('checks a course-level completion threshold when the class rate is %s', (_label, classCompletionRate, shouldFlag) => {
    const findings = findTeacherContentRegressionFindings({
      classCompletionRate,
      needsAttentionStudents: [],
      progressWarnings: [],
    }, classCompletionClaimOutput('The course completion rate is below 50%.'));

    if (shouldFlag) expect(findings).toContain('CLASS_COMPLETION_CLAIM_MISMATCH');
    else expect(findings).not.toContain('CLASS_COMPLETION_CLAIM_MISMATCH');
  });

  it('accepts a student completion reason when class completion is 55 or unavailable', () => {
    for (const classCompletionRate of [55, null]) {
      expect(findTeacherContentRegressionFindings({
        classCompletionRate,
        needsAttentionStudents: [{
          studentId: 'student-a', reasons: ['COMPLETION_RATE_BELOW_50'],
        }],
        progressWarnings: [],
      }, {
        summary: 'Student completion rate needs support.',
        weakTopics: [], progressIssues: [], recommendations: [],
        attentionGroups: [{
          title: 'Student completion rate below 50%',
          studentIds: ['student-a'],
          description: 'This student has a completion rate below 50%.',
        }],
      })).not.toContain('CLASS_COMPLETION_CLAIM_MISMATCH');
    }
  });

  it.each([
    [
      'case 11 completion claim',
      { classCompletionRate: 55 },
      'Một số học sinh có tỷ lệ hoàn thành kế hoạch dưới 50% cần được hỗ trợ.',
    ],
    [
      'case 12 low-average claim',
      { classAverageScore: 74.8 },
      'Một số học sinh có điểm trung bình dưới 60 cần được hỗ trợ.',
    ],
  ])('flags unsupported student-level threshold claim with no per-student evidence: %s', (_label, metrics, summary) => {
    expect(findTeacherContentRegressionFindings({
      ...metrics,
      needsAttentionStudents: [],
      progressWarnings: [],
    }, classCompletionClaimOutput(summary as string))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('flags unsupported individual threshold claims in recommendation titles and descriptions', () => {
    const input = {
      classCompletionRate: 55,
      classAverageScore: 74.8,
      needsAttentionStudents: [],
      progressWarnings: [],
    };
    for (const text of [
      'Học sinh có tỷ lệ hoàn thành kế hoạch dưới 50% cần được hỗ trợ.',
      'Theo dõi học sinh có điểm trung bình dưới 60.',
    ]) {
      expect(findTeacherContentRegressionFindings(input, {
        summary: 'Class metrics are available.', weakTopics: [], progressIssues: [], attentionGroups: [],
        recommendations: [{ title: text, description: text }],
      })).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    }
  });

  it.each([
    [
      'supported low completion despite class completion 55',
      { classCompletionRate: 55 },
      [{ studentId: 'student-a', reasons: ['COMPLETION_RATE_BELOW_50'] }],
      'Một số học sinh có tỷ lệ hoàn thành kế hoạch dưới 50%.',
    ],
    [
      'supported low average despite class average 74.8',
      { classAverageScore: 74.8 },
      [{ studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] }],
      'Một số học sinh có điểm trung bình dưới 60.',
    ],
  ])('accepts a student threshold claim with per-student support: %s', (_label, metrics, needsAttentionStudents, summary) => {
    expect(findTeacherContentRegressionFindings({
      ...metrics,
      needsAttentionStudents,
      progressWarnings: [],
    }, classCompletionClaimOutput(summary as string))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('does not apply the individual-claim check to class-only, topic-only, or conditional text', () => {
    const input = {
      classAverageScore: 74.8,
      classCompletionRate: 55,
      topicAverageScores: [{ topic: { id: 'topic-a' }, averageScore: 52, weakTopic: true }],
      needsAttentionStudents: [],
      progressWarnings: [],
    };
    for (const output of [
      classCompletionClaimOutput('Lớp có điểm trung bình 74,8 và tỷ lệ hoàn thành 55%.'),
      {
        ...classCompletionClaimOutput('Class analysis.'),
        weakTopics: [{ topicId: 'topic-a', reason: 'Điểm trung bình của chủ đề dưới 60.' }],
      },
      classCompletionClaimOutput('Nếu có học sinh có tỷ lệ hoàn thành dưới 50%, hãy kiểm tra tiến độ.'),
    ]) {
      expect(findTeacherContentRegressionFindings(input, output)).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    }
  });

  it('keeps the case-02 mixed-reason group mismatch visible', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        {
          studentId: 'synthetic-student-02a',
          reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'],
        },
        {
          studentId: 'synthetic-student-02b',
          reasons: ['COMPLETION_RATE_BELOW_50'],
        },
      ],
      progressWarnings: [],
    }, {
      summary: 'Class analysis.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Low average and overdue tasks',
        studentIds: ['synthetic-student-02a', 'synthetic-student-02b'],
        description: 'Both students have an average below 60 and one has at least 2 overdue tasks.',
      }],
    })).toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });

  it('rejects the captured case-02 low-average group when it includes the completion-only ID', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        {
          studentId: 'synthetic-student-02a',
          reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'],
        },
        {
          studentId: 'synthetic-student-02b',
          reasons: ['COMPLETION_RATE_BELOW_50'],
        },
      ],
      progressWarnings: [],
    }, {
      summary: 'Một số học sinh có điểm trung bình dưới 60, trong khi một số khác có tỷ lệ hoàn thành dưới 50%.',
      weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Học sinh có điểm trung bình dưới 60',
        studentIds: ['synthetic-student-02a', 'synthetic-student-02b'],
        description: 'Điểm trung bình của học sinh này dưới 60.',
      }],
    })).toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });

  it('accepts a topic-scoped average reason without comparing it to classAverageScore', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 66.8,
      topicAverageScores: [{ topic: { id: 'topic-a' }, averageScore: 51.3, weakTopic: true }],
      needsAttentionStudents: [],
      progressWarnings: [],
    }, {
      summary: 'The class average is 66.8.',
      weakTopics: [{ topicId: 'topic-a', reason: 'Topic average below 60.' }],
      progressIssues: [], attentionGroups: [], recommendations: [],
    })).not.toContain('CLASS_AVERAGE_CLAIM_MISMATCH');
  });

  it('still flags an explicit false overall-class average claim inside a weak-topic reason', () => {
    expect(findTeacherContentRegressionFindings({
      classAverageScore: 66.8,
      topicAverageScores: [{ topic: { id: 'topic-a' }, averageScore: 51.3, weakTopic: true }],
      needsAttentionStudents: [],
      progressWarnings: [],
    }, {
      summary: 'Class analysis.',
      weakTopics: [{ topicId: 'topic-a', reason: 'Class average below 60.' }],
      progressIssues: [], attentionGroups: [], recommendations: [],
    })).toContain('CLASS_AVERAGE_CLAIM_MISMATCH');
  });

  const splitReasonStudents = [
    { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
    { studentId: 'student-b', reasons: ['COMPLETION_RATE_BELOW_50'] },
  ];
  const narrativeOutput = (text: string, field: 'summary' | 'recommendation' = 'summary') => ({
    summary: field === 'summary' ? text : 'Class analysis.',
    weakTopics: [], progressIssues: [], attentionGroups: [],
    recommendations: field === 'recommendation' ? [{ title: 'Support', description: text }] : [],
  });

  it.each([
    ['weak topic reason', { weakTopics: [{ topicId: 'topic-a', reason: 'Điểm trung bình của chủ đề này thấp hơn 60%' }] }],
    ['group description', { attentionGroups: [{ studentIds: ['student-a'], description: 'Học sinh này có điểm trung bình dưới 60% và có ít nhất 2 nhiệm vụ quá hạn.' }] }],
    ['recommendation title', { recommendations: [{ title: 'Hỗ trợ học sinh có điểm trung bình dưới 60%', description: 'Tổ chức ôn tập.' }] }],
    ['English summary', { summary: 'The class average score is 66.8%.' }],
  ])('flags a score written as a percentage in %s', (_label, fields) => {
    expect(findTeacherContentRegressionFindings({ needsAttentionStudents: splitReasonStudents }, {
      ...narrativeOutput('Phân tích lớp.'), ...fields,
    })).toContain('SCORE_MISSTATED_AS_PERCENT');
  });

  it.each([
    'Điểm trung bình 66,8 điểm và tỷ lệ hoàn thành 73%.',
    'Tỷ lệ hoàn thành kế hoạch dưới 50%.',
    'Tiến độ thực tế 30%, kỳ vọng 62%.',
    'The class average score is 66.8 and completion is 73%.',
    'Điểm trung bình chưa có. Tỷ lệ hoàn thành 55%.',
  ])('accepts valid score and percentage units in %s', (summary) => {
    expect(findTeacherContentRegressionFindings({}, narrativeOutput(summary)))
      .not.toContain('SCORE_MISSTATED_AS_PERCENT');
  });

  it.each(['summary', 'recommendation'] as const)('checks the named student reason in %s', (field) => {
    const input = { needsAttentionStudents: splitReasonStudents, progressWarnings: [{ studentId: 'student-c' }] };
    for (const id of ['student-b', 'student-c']) {
      expect(findTeacherContentRegressionFindings(input, narrativeOutput(
        `Học sinh ${id} có điểm trung bình dưới 60.`, field,
      ))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    }
  });

  it('checks each reason asserted about the same named student', () => {
    const input = { needsAttentionStudents: splitReasonStudents, progressWarnings: [{ studentId: 'student-c' }] };
    const claims = 'có điểm trung bình dưới 60 và có ít nhất 2 nhiệm vụ quá hạn.';
    expect(findTeacherContentRegressionFindings(input, narrativeOutput(`Học sinh student-b ${claims}`)))
      .toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    expect(findTeacherContentRegressionFindings(input, narrativeOutput(`Học sinh student-a ${claims}`)))
      .not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    expect(findTeacherContentRegressionFindings(input, narrativeOutput(
      'Học sinh student-c có điểm trung bình dưới 60 hoặc có tỷ lệ hoàn thành dưới 50%.',
    ))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    expect(findTeacherContentRegressionFindings(input, narrativeOutput(
      'Học sinh student-a có điểm trung bình dưới 60 hoặc có tỷ lệ hoàn thành dưới 50%.',
    ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('checks a reason after a different metric asserted about the same named student', () => {
    expect(findTeacherContentRegressionFindings({ needsAttentionStudents: splitReasonStudents }, narrativeOutput(
      'Học sinh student-a có điểm trung bình 70 và có tỷ lệ hoàn thành dưới 50%.',
    ))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('does not read a negated score threshold as a low-score claim', () => {
    for (const needsAttentionStudents of [splitReasonStudents, []]) {
      expect(findTeacherContentRegressionFindings({ needsAttentionStudents }, narrativeOutput(
        'Học sinh student-b có điểm trung bình không dưới 60.',
      ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    }
    expect(findTeacherContentRegressionFindings({ needsAttentionStudents: splitReasonStudents }, narrativeOutput(
      'Học sinh student-b có điểm trung bình không cao (dưới 60).',
    ))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it.each([
    'Học sinh student-a có điểm trung bình dưới 60.',
    'Nếu học sinh student-b có điểm trung bình dưới 60, hãy theo dõi thêm.',
    'Học sinh student-a có tiến độ thấp, còn một số học sinh khác có tỷ lệ hoàn thành dưới 50%.',
    'Học sinh student-b-extra có điểm trung bình dưới 60.',
  ])('preserves supported and ambiguous wording in %s', (summary) => {
    expect(findTeacherContentRegressionFindings({ needsAttentionStudents: splitReasonStudents }, narrativeOutput(summary)))
      .not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it.each([
    ['03', { classAverageScore: 84.6, classCompletionRate: 92 },
      'Học sinh trong lớp đều có điểm trung bình trên 60 và tỷ lệ hoàn thành kế hoạch cao. Không có học sinh nào có nhiều hơn một lý do cần chú ý.',
      'STUDENT_SCORE_INFERRED_FROM_CLASS_AVERAGE'],
    ['11', { classAverageScore: null, classCompletionRate: 55 },
      'Một số học sinh có tỷ lệ hoàn thành kế hoạch dưới 50%.', 'NARRATIVE_REASON_CLAIM_MISMATCH'],
    ['12', { classAverageScore: 74.8, classCompletionRate: null },
      'Một số học sinh có điểm trung bình dưới 60.', 'NARRATIVE_REASON_CLAIM_MISMATCH'],
  ])('replays the summary from v22 case %s', (_caseId, metrics, summary, finding) => {
    expect(findTeacherContentRegressionFindings({
      ...metrics, needsAttentionStudents: [], progressWarnings: [],
    }, narrativeOutput(summary))).toContain(finding);
  });

  it.each(['summary', 'recommendation'] as const)(
    'flags a same-subject conjunctive reason claim with no student intersection in %s',
    (field) => {
      expect(findTeacherContentRegressionFindings({
        needsAttentionStudents: splitReasonStudents,
        progressWarnings: [],
      }, narrativeOutput(
        'Học sinh có điểm trung bình dưới 60 và tỷ lệ hoàn thành kế hoạch dưới 50% cần được hỗ trợ.',
        field,
      ))).toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
    },
  );

  it('does not combine reason claims across separate sentences in a summary', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: splitReasonStudents,
      progressWarnings: [],
    }, narrativeOutput(
      'Một số học sinh có điểm trung bình dưới 60. Một số học sinh khác có tỷ lệ hoàn thành kế hoạch dưới 50% và cần được hỗ trợ.',
    ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('accepts a separate-subject conjunction for different student groups', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: splitReasonStudents,
      progressWarnings: [],
    }, narrativeOutput(
      'Một số học sinh có điểm trung bình dưới 60, và một số học sinh khác có tỷ lệ hoàn thành dưới 50%.',
    ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('accepts an explicit OR over reason signals held by different students', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: splitReasonStudents,
      progressWarnings: [],
    }, narrativeOutput(
      'Học sinh có điểm trung bình dưới 60 hoặc tỷ lệ hoàn thành kế hoạch dưới 50% cần được hỗ trợ.',
    ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('accepts a same-subject multi-reason claim when one student has both reasons', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [{
        studentId: 'student-a',
        reasons: ['AVERAGE_SCORE_BELOW_60', 'COMPLETION_RATE_BELOW_50'],
      }],
      progressWarnings: [],
    }, narrativeOutput(
      'Học sinh có điểm trung bình dưới 60 và tỷ lệ hoàn thành kế hoạch dưới 50% cần được hỗ trợ.',
    ))).not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('leaves a narrative with unclear subject scope for manual review', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: splitReasonStudents,
      progressWarnings: [],
    }, narrativeOutput('Có tín hiệu điểm số thấp và tỷ lệ hoàn thành thấp.')))
      .not.toContain('NARRATIVE_REASON_CLAIM_MISMATCH');
  });

  it('detects ID ordinal inference, progress-to-score errors, and unsupported reasons', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [],
      progressWarnings: [{ studentId: 'synthetic-student-06a', actualProgress: 38, expectedProgress: 67 }],
    }, {
      summary: 'Hỗ trợ sinh viên số 06a', weakTopics: [],
      progressIssues: [{ studentId: 'synthetic-student-06a', description: 'Điểm trung bình dưới 60' }],
      attentionGroups: [], recommendations: [],
    })).toEqual(expect.arrayContaining([
      'OPAQUE_ID_INTERPRETED_AS_ORDINAL',
      'ATTENTION_REASON_PLACED_IN_PROGRESS_ISSUE',
      'PROGRESS_MISSTATED_AS_SCORE',
    ]));
  });

  it('accepts a reason-code explanation supplied for that same student', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [{ studentId: 'student-a', reasons: ['OVERDUE_TASKS_AT_LEAST_2'] }],
      progressWarnings: [{ studentId: 'student-a', actualProgress: 30, expectedProgress: 60 }],
    }, {
      summary: 'Class has an attention signal.', weakTopics: [],
      progressIssues: [{ studentId: 'student-a', description: 'Actual progress 30%, expected 60%.' }],
      attentionGroups: [{ title: 'Needs support', studentIds: ['student-a'], description: 'At least 2 overdue tasks.' }],
      recommendations: [],
    })).toEqual([]);
  });

  it('does not mistake an explicit score disclaimer for converting progress into a score', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [],
      progressWarnings: [{ studentId: 'student-a', actualProgress: 30, expectedProgress: 60 }],
    }, {
      summary: 'Progress is below expected.', weakTopics: [],
      progressIssues: [{ studentId: 'student-a', description: 'Actual progress 30%, expected 60%. This is not a score.' }],
      attentionGroups: [], recommendations: [],
    })).toEqual([]);
  });

  it('detects raw reason codes and reason-code crossovers', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [],
      progressWarnings: [{ studentId: 'student-a', actualProgress: 30, expectedProgress: 60 }],
    }, {
      summary: 'There are 2 overdue tasks.', weakTopics: [],
      progressIssues: [{ studentId: 'student-a', description: 'AVERAGE_SCORE_BELOW_60' }],
      attentionGroups: [{ title: 'Needs attention', studentIds: ['student-a'], description: 'Average score below 60.' }],
      recommendations: [],
    })).toEqual(expect.arrayContaining([
      'REASON_CODE_NOT_INTERPRETED',
      'ATTENTION_REASON_PLACED_IN_PROGRESS_ISSUE',
      'REASON_CLAIM_MISMATCHES_GROUP_IDS',
      'REASON_CLAIM_MISMATCHES_GROUP_IDS',
    ]));
  });

  it('flags the case-16 reason claim when a conjunctive description does not fit every group ID', () => {
    const input = {
      needsAttentionStudents: [
        { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-d', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-f', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-i', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-l', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-b', reasons: ['COMPLETION_RATE_BELOW_50'] },
        { studentId: 'student-e', reasons: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-h', reasons: ['COMPLETION_RATE_BELOW_50'] },
        { studentId: 'student-j', reasons: ['COMPLETION_RATE_BELOW_50'] },
        { studentId: 'student-c', reasons: ['OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-g', reasons: ['OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-k', reasons: ['OVERDUE_TASKS_AT_LEAST_2'] },
      ],
      progressWarnings: [],
    };
    const output = {
      summary: 'Hỗ trợ theo tín hiệu đã cung cấp.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [
        {
          title: 'Điểm trung bình của học sinh dưới 60',
          studentIds: ['student-a', 'student-d', 'student-f', 'student-i', 'student-l'],
          description: 'Các học sinh này có điểm trung bình dưới 60 và có ít nhất 2 nhiệm vụ quá hạn.',
        },
        {
          title: 'Tỷ lệ hoàn thành kế hoạch của học sinh dưới 50%',
          studentIds: ['student-b', 'student-e', 'student-h', 'student-j'],
          description: 'Các học sinh này có tỷ lệ hoàn thành dưới 50% và có ít nhất 2 nhiệm vụ quá hạn.',
        },
        {
          title: 'Học sinh có ít nhất 2 nhiệm vụ quá hạn',
          studentIds: ['student-a', 'student-c', 'student-e', 'student-g', 'student-i', 'student-k'],
          description: 'Mỗi học sinh trong nhóm có ít nhất 2 nhiệm vụ quá hạn.',
        },
      ],
    };

    expect(findTeacherContentRegressionFindings(input, output))
      .toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });

  it('flags a claimed reason missing from an ID that has a different supported reason', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [{
        studentId: 'student-a',
        reasons: ['OVERDUE_TASKS_AT_LEAST_2'],
      }],
      progressWarnings: [{ studentId: 'student-a', actualProgress: 27, expectedProgress: 58 }],
    }, {
      summary: 'Hỗ trợ nhóm.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Học sinh có điểm trung bình dưới 60 và nhiệm vụ quá hạn',
        studentIds: ['student-a'],
        description: 'Học sinh này có điểm trung bình dưới 60 và có ít nhất 2 nhiệm vụ quá hạn.',
      }],
    })).toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });

  it('allows a multi-reason group when each listed ID has every conjunctive reason', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
        { studentId: 'student-i', reasons: ['AVERAGE_SCORE_BELOW_60', 'OVERDUE_TASKS_AT_LEAST_2'] },
      ],
      progressWarnings: [],
    }, {
      summary: 'Hỗ trợ nhóm.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Điểm trung bình dưới 60',
        studentIds: ['student-a', 'student-i'],
        description: 'Mỗi học sinh có ít nhất 2 nhiệm vụ quá hạn.',
      }],
    })).toEqual([]);
  });

  it('accepts an explicit OR claim when every listed ID supports at least one alternative', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-b', reasons: ['COMPLETION_RATE_BELOW_50'] },
      ],
      progressWarnings: [],
    }, {
      summary: 'Hỗ trợ nhóm.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Hỗ trợ học sinh có điểm trung bình dưới 60 hoặc tỷ lệ hoàn thành dưới 50%',
        studentIds: ['student-a', 'student-b'],
        description: 'Các tín hiệu này do backend cung cấp.',
      }],
    })).toEqual([]);
  });

  it('checks title and description claims independently when one field is OR and the other is conjunctive', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-b', reasons: ['COMPLETION_RATE_BELOW_50', 'OVERDUE_TASKS_AT_LEAST_2'] },
      ],
      progressWarnings: [],
    }, {
      summary: 'Hỗ trợ nhóm.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Điểm trung bình dưới 60 hoặc tỷ lệ hoàn thành dưới 50%',
        studentIds: ['student-a', 'student-b'],
        description: 'Mọi học sinh trong nhóm có ít nhất 2 nhiệm vụ quá hạn.',
      }],
    })).toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });

  it('does not let an OR connector hide unsupported conjunctive claims in the same field', () => {
    expect(findTeacherContentRegressionFindings({
      needsAttentionStudents: [
        { studentId: 'student-a', reasons: ['AVERAGE_SCORE_BELOW_60'] },
        { studentId: 'student-b', reasons: ['OVERDUE_TASKS_AT_LEAST_2'] },
      ],
      progressWarnings: [],
    }, {
      summary: 'Hỗ trợ nhóm.', weakTopics: [], progressIssues: [], recommendations: [],
      attentionGroups: [{
        title: 'Điểm trung bình dưới 60 và tỷ lệ hoàn thành dưới 50% hoặc có ít nhất 2 nhiệm vụ quá hạn',
        studentIds: ['student-a', 'student-b'],
        description: 'Nhóm cần được hỗ trợ.',
      }],
    })).toContain('REASON_CLAIM_MISMATCHES_GROUP_IDS');
  });
});
