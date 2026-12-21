import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { getDatabaseName, loadAiConfig } from './ai.config';
import { AiOutputValidator } from './ai-output.validator';
import { AiRequestLogService } from './ai-request-log.service';
import { AiConfig } from './ai.config';
import { AiGateway } from './ai.gateway';
import { AiSyntheticDataScopeService } from './ai-synthetic-data-scope';
import { AI_CAPACITY_CONFIG, AiService } from './ai.service';

export const AI_CONFIG = 'AI_CONFIG';

@Module({
  imports: [ConfigModule, PrismaModule],
  providers: [
    {
      provide: AI_CONFIG,
      useFactory: (config: ConfigService) => loadAiConfig({
        AI_RUNTIME_BASE_URL: config.get('AI_RUNTIME_BASE_URL'),
        AI_RUNTIME_TOKEN: config.get('AI_RUNTIME_TOKEN'),
      }),
      inject: [ConfigService],
    },
    {
      provide: AI_CAPACITY_CONFIG,
      useFactory: (config: ConfigService, runtimeConfig: AiConfig) => ({
        nodeEnv: config.get('NODE_ENV'),
        demoFlag: config.get('DEMO_STUDENT_AI_ENABLED') ?? 'false',
        dacnDevFlag: config.get('STUDENT_AI_DACN_DEV_ENABLED') ?? 'false',
        adminDevFlag: config.get('AI_ADMIN_UNCERTIFIED_DEV_ENABLED') ?? 'false',
        phase1Flag: config.get('STUDENT_AI_PHASE1_ENABLED') ?? 'false',
        teacherDevFlag: config.get('TEACHER_AI_DEV_ENABLED') ?? 'false',
        databaseName: getDatabaseName(config.get('DATABASE_URL')),
        runtimeAvailable: runtimeConfig.available,
      }),
      inject: [ConfigService, AI_CONFIG],
    },
    { provide: AiGateway, useFactory: (config: AiConfig) => new AiGateway(config), inject: [AI_CONFIG] },
    { provide: AiOutputValidator, useFactory: () => new AiOutputValidator() },
    AiSyntheticDataScopeService,
    AiRequestLogService,
    AiService,
  ],
  exports: [AI_CONFIG, AiOutputValidator, AiRequestLogService, AiService],
})
export class AiModule {}
