import { describe, expect, it } from 'vitest';
import { assessmentClassificationLabel, planStatusLabel, priorityLabel, taskStatusLabel } from './student-labels';

describe('Vietnamese Student UI labels', () => {
  it('maps task statuses without changing their API values', () => {
    expect(taskStatusLabel).toEqual({ TODO: 'Chưa thực hiện', IN_PROGRESS: 'Đang thực hiện', COMPLETED: 'Hoàn thành' });
  });

  it('maps priority and learning-result classifications consistently', () => {
    expect(priorityLabel).toEqual({ HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' });
    expect(assessmentClassificationLabel).toEqual({
      GOOD: 'Tốt', NEEDS_REINFORCEMENT: 'Cần củng cố', PRIORITY: 'Cần ưu tiên',
    });
    expect(planStatusLabel).toEqual({ ACTIVE: 'Kế hoạch đang thực hiện', COMPLETED: 'Kế hoạch đã hoàn thành', ARCHIVED: 'Kế hoạch đã lưu trữ' });
  });
});
