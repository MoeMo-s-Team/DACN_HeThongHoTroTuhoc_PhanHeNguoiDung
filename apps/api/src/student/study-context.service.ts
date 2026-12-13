import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.service';
import { ValidateStudyContextRequestDto, ValidateStudyContextResponseDto } from './study-context.dto';

@Injectable()
export class StudyContextService {
  validate(user: AuthUser, input: ValidateStudyContextRequestDto, now = new Date(), phase1MinutePrecision = false): ValidateStudyContextResponseDto {
    if (user.role !== 'STUDENT') {
      throw new ForbiddenException({ code: 'FORBIDDEN_RESOURCE', message: 'Không có quyền truy cập tài nguyên này.', details: null });
    }

    const goal = input.goal.trim();
    if (!goal) throw new BadRequestException(['goal must not be empty']);
    if (new Date(input.targetDeadline) <= now) throw new BadRequestException(['targetDeadline must be in the future']);
    const availableMinutesPerWeek = phase1MinutePrecision
      ? normalizePhase1Minutes(input.availableHoursPerWeek)
      : input.availableHoursPerWeek * 60;
    if (phase1MinutePrecision && !isValidAvailableMinutes(availableMinutesPerWeek)) {
      throw new BadRequestException(['availableHoursPerWeek must normalize to between 1 and 2147483647 whole minutes']);
    }

    return {
      goal,
      availableMinutesPerWeek,
      targetDeadline: input.targetDeadline,
    };
  }
}

function normalizePhase1Minutes(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) return Number.NaN;
  const [, whole, fraction = '', exponent = '0'] = hours.toString().toLowerCase().match(/^(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/)!;
  const numerator = BigInt(`${whole}${fraction}`) * 60n;
  const scale = fraction.length - Number(exponent);
  if (scale <= 0) return Number(numerator * 10n ** BigInt(-scale));
  const denominator = 10n ** BigInt(scale);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return Number(quotient + (remainder * 2n >= denominator ? 1n : 0n));
}

export function isValidAvailableMinutes(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}
