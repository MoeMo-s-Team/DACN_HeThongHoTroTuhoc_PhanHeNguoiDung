import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.service';
import { StudyContextService } from './study-context.service';

const student: AuthUser = {
  id: '10000000-0000-4000-8000-000000000001',
  fullName: 'Student One',
  email: 'student.one@example.test',
  role: 'STUDENT',
  status: 'ACTIVE',
};

describe('StudyContextService', () => {
  const service = new StudyContextService();

  it('trims the goal and normalizes fractional weekly hours into minutes', () => {
    expect(service.validate(student, {
      goal: '  Học cấu trúc dữ liệu  ',
      availableHoursPerWeek: 7.5,
      targetDeadline: '2026-12-01T00:00:00.000Z',
    }, new Date('2026-11-01T00:00:00.000Z'))).toEqual({
      goal: 'Học cấu trúc dữ liệu',
      availableMinutesPerWeek: 450,
      targetDeadline: '2026-12-01T00:00:00.000Z',
    });
  });

  it('preserves fractional minutes outside Phase 1', () => {
    expect(service.validate(student, {
      goal: 'Goal', availableHoursPerWeek: 1.3333, targetDeadline: '2099-12-01T00:00:00.000Z',
    }, new Date('2026-11-01T00:00:00.000Z')).availableMinutesPerWeek).toBe(1.3333 * 60);
  });

  it.each([
    [1.3333, 80],
    [1.025, 62],
    [1.024999, 61],
    [1.025001, 62],
    [0.008333333333333335, 1],
    [0.024999, 1],
    [0.025, 2],
    [0.025001, 2],
    [2_147_483_647 / 60, 2_147_483_647],
  ])('rounds Phase 1 input %s hours to %s whole minutes', (availableHoursPerWeek, availableMinutesPerWeek) => {
    expect(service.validate(student, {
      goal: 'Goal', availableHoursPerWeek, targetDeadline: '2099-12-01T00:00:00.000Z',
    }, new Date('2026-11-01T00:00:00.000Z'), true).availableMinutesPerWeek).toBe(availableMinutesPerWeek);
  });

  it.each([0.001, 0.008333333333333333, 2_147_483_648 / 60])('rejects Phase 1 %s hours when normalized minutes are outside the stored range', (availableHoursPerWeek) => {
    expect(() => service.validate(student, {
      goal: 'Goal', availableHoursPerWeek, targetDeadline: '2099-12-01T00:00:00.000Z',
    }, new Date('2026-11-01T00:00:00.000Z'), true)).toThrow(BadRequestException);
  });

  it('rejects a non-Student before processing the request', () => {
    expect(() => service.validate({ ...student, role: 'TEACHER' }, {
      goal: 'Goal', availableHoursPerWeek: 1, targetDeadline: '2026-12-01T00:00:00.000Z',
    })).toThrow(ForbiddenException);
  });
});
