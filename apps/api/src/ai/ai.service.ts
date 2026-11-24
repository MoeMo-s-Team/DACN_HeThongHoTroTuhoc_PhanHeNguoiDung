import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth.service';
import { assertAiCapacityProfileAvailable } from './ai-capacity-preflight';
import { AiRequestLogService } from './ai-request-log.service';
import { AiTaskKey } from './ai-task.registry';
import { AiGateway } from './ai.gateway';

export const AI_DEMO_CONFIG = 'AI_DEMO_CONFIG';

@Injectable()
export class AiService {
  constructor(
    private readonly gateway: AiGateway,
    private readonly requestLog: AiRequestLogService,
    @Inject(AI_DEMO_CONFIG) private readonly demoConfig: { nodeEnv: unknown; enabled: unknown; runtimeAvailable: boolean },
  ) {}

  async infer(user: AuthUser, feature: AiTaskKey, input: unknown): Promise<Record<string, unknown>> {
    assertAiCapacityProfileAvailable(feature, this.demoConfig.nodeEnv, this.demoConfig.enabled, this.demoConfig.runtimeAvailable);
    const requestId = randomUUID();
    return this.requestLog.runAttempt({
      userId: user.id,
      feature,
      requestId,
      input,
      dispatch: () => this.gateway.infer(feature, requestId, input),
    });
  }
}
