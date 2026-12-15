import { ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.service';
import { AiService } from '../ai/ai.service';
import { StudentDashboardService } from './student-dashboard.service';

function forbidden() {
  return new ForbiddenException({ code: 'FORBIDDEN_RESOURCE', message: 'Không có quyền truy cập tài nguyên này.', details: null });
}
function insufficientData() {
  return new UnprocessableEntityException({ code: 'INSUFFICIENT_DATA', message: 'Chưa có kết quả đánh giá để phân tích.', details: null });
}

@Injectable()
export class StudentLearningAnalysisService {
  constructor(private readonly dashboard: StudentDashboardService, private readonly ai: AiService) {}

  async analyze(user: AuthUser, goal?: string) {
    if (user.role !== 'STUDENT') throw forbidden();
    const assessmentResults = await this.dashboard.getAssessmentResults(user);
    if (!assessmentResults.items.length) throw insufficientData();
    const currentProgress = await this.dashboard.getProgress(user);
    const input = {
      goal: goal?.trim() || null,
      assessments: assessmentResults.items.map((item) => ({
        topicId: item.topic.id, topicName: item.topic.name, score: item.score, classification: item.classification,
      })),
      progress: currentProgress.metrics ? {
        completedTasks: currentProgress.metrics.completedTasks,
        totalTasks: currentProgress.metrics.totalTasks,
        completionPercentage: currentProgress.metrics.completionPercentage,
        actualProgress: currentProgress.metrics.actualProgress,
        expectedProgress: currentProgress.metrics.expectedProgress,
        overdueTasks: currentProgress.metrics.overdueTasks,
        slowProgress: currentProgress.metrics.slowProgress,
      } : null,
    };
    const output = await this.ai.infer(user, 'STUDENT_LEARNING_ANALYSIS', input);
    const reasons = output.reasons as string[];
    const priorityTopics = assessmentResults.items.filter((item) => item.classification === 'PRIORITY');
    return {
      summary: reasons[0],
      suggestions: reasons.slice(1),
      strengths: assessmentResults.items.filter((item) => item.classification === 'GOOD').map((item) => item.topic.name),
      areasToImprove: assessmentResults.items.filter((item) => item.classification !== 'GOOD').map((item) => item.topic.name),
      priorityTopics: priorityTopics.map((item) => ({
        topicId: item.topic.id, topicName: item.topic.name, reason: 'Kết quả đánh giá thuộc nhóm cần ưu tiên.',
      })),
      reasons,
    };
  }
}
