import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { AiModule } from './ai.module';
import { AI_CAPACITY_CONFIG } from './ai.service';

describe('AiModule Teacher configuration', () => {
  it.each([
    [undefined, 'false'], ['false', 'false'], ['true', 'true'],
  ])('wires TEACHER_AI_DEV_ENABLED=%s as %s', async (flag, expected) => {
    const values: Record<string, unknown> = {
      NODE_ENV: 'development', DATABASE_URL: 'postgresql://unused:unused@localhost:5433/dacn',
      AI_RUNTIME_BASE_URL: 'http://127.0.0.1:8001', AI_RUNTIME_TOKEN: 'test-only-runtime-token',
      TEACHER_AI_DEV_ENABLED: flag,
    };
    const module = await Test.createTestingModule({ imports: [ConfigModule, AiModule] })
      .overrideProvider(ConfigService).useValue({ get: (key: string) => values[key] })
      .overrideProvider(PrismaService).useValue({})
      .compile();
    try {
      expect(module.get(AI_CAPACITY_CONFIG)).toMatchObject({
        teacherDevFlag: expected, nodeEnv: 'development', databaseName: 'dacn', runtimeAvailable: true,
        demoFlag: 'false', dacnDevFlag: 'false', phase1Flag: 'false',
      });
    } finally {
      await module.close();
    }
  });
});
