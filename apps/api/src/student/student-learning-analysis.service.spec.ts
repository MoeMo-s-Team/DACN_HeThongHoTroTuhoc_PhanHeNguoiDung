import { AuthUser } from '../auth/auth.service';
import { StudentLearningAnalysisService } from './student-learning-analysis.service';

describe('StudentLearningAnalysisService', () => {
  const student: AuthUser = { id: 'student-1', fullName: 'Student', email: 's@example.test', role: 'STUDENT', status: 'ACTIVE' };

  it('returns INSUFFICIENT_DATA without AI when no assessment exists', async () => {
    const dashboard = { getAssessmentResults: jest.fn().mockResolvedValue({ items: [] }), getProgress: jest.fn() };
    const ai = { infer: jest.fn() };
    const service = new StudentLearningAnalysisService(dashboard as never, ai as never);

    await expect(service.analyze(student)).rejects.toMatchObject({ response: { code: 'INSUFFICIENT_DATA' } });
    expect(dashboard.getProgress).not.toHaveBeenCalled();
    expect(ai.infer).not.toHaveBeenCalled();
  });

  it('derives classifications from assessment results and maps AI commentary only', async () => {
    const assessmentResults = { items: [
      { topic: { id: 'topic-good', name: 'Mảng' }, score: 90, classification: 'GOOD' as const, evaluatedAt: new Date() },
      { topic: { id: 'topic-needs', name: 'Cây' }, score: 70, classification: 'NEEDS_REINFORCEMENT' as const, evaluatedAt: new Date() },
      { topic: { id: 'topic-priority', name: 'Đồ thị' }, score: 50, classification: 'PRIORITY' as const, evaluatedAt: new Date() },
    ] };
    const dashboard = {
      getAssessmentResults: jest.fn().mockResolvedValue(assessmentResults),
      getProgress: jest.fn().mockResolvedValue({ hasCurrentPlan: false, metrics: null }),
    };
    const ai = { infer: jest.fn().mockResolvedValue({ strengths: [], areasToImprove: [], priorityTopics: [], reasons: ['Bạn có nền tảng tốt ở một số chủ đề.', 'Ôn lại cây và đồ thị bằng ví dụ.'] }) };
    const service = new StudentLearningAnalysisService(dashboard as never, ai as never);

    const result = await service.analyze(student, '  Improve trees  ');

    expect(ai.infer).toHaveBeenCalledWith(student, 'STUDENT_LEARNING_ANALYSIS', {
      goal: 'Improve trees', assessments: [
        { topicId: 'topic-good', topicName: 'Mảng', score: 90, classification: 'GOOD' },
        { topicId: 'topic-needs', topicName: 'Cây', score: 70, classification: 'NEEDS_REINFORCEMENT' },
        { topicId: 'topic-priority', topicName: 'Đồ thị', score: 50, classification: 'PRIORITY' },
      ],
      progress: null,
    });
    expect(dashboard.getProgress).toHaveBeenCalledWith(student);
    expect(result).toEqual({
      summary: 'Bạn có nền tảng tốt ở một số chủ đề.',
      suggestions: ['Ôn lại cây và đồ thị bằng ví dụ.'],
      strengths: ['Mảng'],
      areasToImprove: ['Cây', 'Đồ thị'],
      priorityTopics: [{ topicId: 'topic-priority', topicName: 'Đồ thị', reason: 'Kết quả đánh giá thuộc nhóm cần ưu tiên.' }],
      reasons: ['Bạn có nền tảng tốt ở một số chủ đề.', 'Ôn lại cây và đồ thị bằng ví dụ.'],
    });
  });

  it('includes backend-calculated current-plan progress in the AI input', async () => {
    const assessmentResults = { items: [
      { topic: { id: 'topic-1', name: 'Mảng' }, score: 90, classification: 'GOOD' as const, evaluatedAt: new Date() },
    ] };
    const progress = {
      completedTasks: 2,
      totalTasks: 4,
      completionPercentage: 50,
      actualProgress: 45,
      expectedProgress: 60,
      overdueTasks: 1,
      slowProgress: true,
    };
    const dashboard = {
      getAssessmentResults: jest.fn().mockResolvedValue(assessmentResults),
      getProgress: jest.fn().mockResolvedValue({ hasCurrentPlan: true, metrics: progress }),
    };
    const ai = { infer: jest.fn().mockResolvedValue({ reasons: ['Tiếp tục học tập.'] }) };
    const service = new StudentLearningAnalysisService(dashboard as never, ai as never);

    await service.analyze(student);

    expect(ai.infer).toHaveBeenCalledWith(student, 'STUDENT_LEARNING_ANALYSIS', {
      goal: null,
      assessments: [{ topicId: 'topic-1', topicName: 'Mảng', score: 90, classification: 'GOOD' }],
      progress,
    });
  });
});
