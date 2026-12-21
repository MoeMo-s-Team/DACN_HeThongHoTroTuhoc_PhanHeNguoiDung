import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { AiCapacityPreflightConfig, assertAiCapacityProfileAvailable, createAiRuntimeUnavailableError, DACN_DEVELOPMENT_AI_EXPIRES_AT, DACN_PHASE1_AI_EXPIRES_AT, isAiAdminDevelopmentEnabled, isDacnDevelopmentEnabled, isDacnPhase1Enabled } from './ai-capacity-preflight';
import { AiRequestLogService } from './ai-request-log.service';
import { AiTaskKey } from './ai-task.registry';
import { AiGateway } from './ai.gateway';
import { AiSyntheticDataScopeService } from './ai-synthetic-data-scope';

export const AI_CAPACITY_CONFIG = 'AI_CAPACITY_CONFIG';

type AiCapacityConfig = AiCapacityPreflightConfig;

@Injectable()
export class AiService {
  constructor(
    private readonly gateway: AiGateway,
    private readonly requestLog: AiRequestLogService,
    @Inject(AI_CAPACITY_CONFIG) private readonly capacityConfig: AiCapacityConfig,
    private readonly syntheticDataScope: AiSyntheticDataScopeService,
  ) {}

  async infer(user: AuthUser, feature: AiTaskKey, input: unknown): Promise<Record<string, unknown>> {
    const preflightConfig = { ...this.capacityConfig };
    assertAiCapacityProfileAvailable(feature, preflightConfig);
    if (feature === 'TEACHER_CLASS_ANALYSIS') {
      // Teacher application services retain class ownership and minimum-data checks.
      if (user.role !== 'TEACHER' || user.status !== 'ACTIVE') throw createAiRuntimeUnavailableError();
    } else {
      if (feature.startsWith('ADMIN_') && (user.role !== 'ADMINISTRATOR' || user.status !== 'ACTIVE')) throw createAiRuntimeUnavailableError();
      if (feature.startsWith('STUDENT_') && isDacnPhase1Enabled(preflightConfig)
        && (user.role !== 'STUDENT' || user.status !== 'ACTIVE')) throw createAiRuntimeUnavailableError();
      if (feature.startsWith('ADMIN_') && !isAiAdminDevelopmentEnabled(preflightConfig)) throw createAiRuntimeUnavailableError();
      if (feature.startsWith('STUDENT_') && this.capacityConfig.databaseName === 'dacn' && !isDacnPhase1Enabled(preflightConfig)
        && !await this.syntheticDataScope.isAllowed(user, feature, input)) throw createAiRuntimeUnavailableError();
    }
    const requestId = randomUUID();
    return this.requestLog.runAttempt({
      userId: user.id,
      feature,
      requestId,
      input,
      dispatch: () => this.gateway.infer(feature, requestId, input),
    });
  }

  isDacnDevelopmentScopeEnabled(): boolean {
    return isDacnDevelopmentEnabled(this.capacityConfig);
  }

  isDacnPhase1Enabled(): boolean {
    return isDacnPhase1Enabled(this.capacityConfig);
  }

  dacnPhase1ExpiresAt(): Date {
    return new Date(DACN_PHASE1_AI_EXPIRES_AT);
  }

  isDacnDatabase(): boolean {
    return this.capacityConfig.databaseName === 'dacn';
  }

  dacnDevelopmentScopeExpiresAt(): Date {
    return new Date(DACN_DEVELOPMENT_AI_EXPIRES_AT);
  }
}
