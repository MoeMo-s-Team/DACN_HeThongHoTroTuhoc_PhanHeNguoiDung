import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { StudyPlanTaskEditDto } from './study-plan-apply.dto';

describe('StudyPlanTaskEditDto', () => {
  it('trims a supplied task goal and accepts a non-empty value', async () => {
    const dto = plainToInstance(StudyPlanTaskEditDto, { previewTaskId: 'task-1', goal: '  Review graphs  ' });

    expect(dto.goal).toBe('Review graphs');
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rejects a whitespace-only task goal', async () => {
    const dto = plainToInstance(StudyPlanTaskEditDto, { previewTaskId: 'task-1', goal: '   ' });

    await expect(validate(dto)).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ property: 'goal' }),
    ]));
  });

  it('accepts an omitted task goal', async () => {
    const dto = plainToInstance(StudyPlanTaskEditDto, { previewTaskId: 'task-1' });

    await expect(validate(dto)).resolves.toEqual([]);
  });
});
