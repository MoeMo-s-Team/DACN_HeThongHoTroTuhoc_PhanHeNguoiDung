import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { AI_RUNTIME_TIMEOUT_MS, getDatabaseName, loadAiConfig } from './ai.config';
import { AI_CONFIG, AiModule } from './ai.module';
import { AI_CAPACITY_CONFIG } from './ai.service';

describe('AI runtime configuration', () => {
  it('loads valid server-side settings and fixes the attempt timeout at 60 seconds', () => {
    expect(loadAiConfig({
      AI_RUNTIME_BASE_URL: 'https://runtime.example/v1',
      AI_RUNTIME_TOKEN: 'runtime-secret',
    })).toEqual({
      available: true,
      baseUrl: 'https://runtime.example/v1',
      token: 'runtime-secret',
      timeoutMs: 60_000,
    });
    expect(AI_RUNTIME_TIMEOUT_MS).toBe(60_000);
  });

  it('marks missing AI settings unavailable without throwing', () => {
    expect(loadAiConfig({})).toEqual({
      available: false,
      reason: 'missing_configuration',
      timeoutMs: 60_000,
    });
  });

  it('extracts only the database name from a valid Prisma URL', () => {
    expect(getDatabaseName('postgresql://user:secret@localhost:5433/dacn?schema=public')).toBe('dacn');
    expect(getDatabaseName('not a URL')).toBeNull();
    expect(getDatabaseName(undefined)).toBeNull();
  });

  it.each([
    ['malformed URL', { AI_RUNTIME_BASE_URL: 'file:///runtime', AI_RUNTIME_TOKEN: 'runtime-secret' }],
    ['blank token', { AI_RUNTIME_BASE_URL: 'https://runtime.example', AI_RUNTIME_TOKEN: '   ' }],
  ])('marks %s unavailable without exposing the token', (_case, values) => {
    const config = loadAiConfig(values);
    expect(config).toEqual({ available: false, reason: 'invalid_configuration', timeoutMs: 60_000 });
    expect(JSON.stringify(config)).not.toContain('runtime-secret');
  });

  it('loads the development database opt-in from backend configuration', async () => {
    const values: Record<string, string> = {
      NODE_ENV: 'development',
      DEMO_STUDENT_AI_ENABLED: 'false',
      STUDENT_AI_DACN_DEV_ENABLED: 'true',
      STUDENT_AI_PHASE1_ENABLED: 'true',
      AI_ADMIN_UNCERTIFIED_DEV_ENABLED: 'true',
      TEACHER_AI_DEV_ENABLED: 'true',
      DATABASE_URL: 'postgresql://dacn:dacn_dev_password@localhost:5433/dacn?schema=public',
      AI_RUNTIME_BASE_URL: 'https://runtime.example/v1',
      AI_RUNTIME_TOKEN: 'runtime-secret',
    };
    const configService = { get: (key: string) => values[key] };
    const app: TestingModule = await Test.createTestingModule({ imports: [AiModule] })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .overrideProvider(PrismaService)
      .useValue({ assessmentResult: { findMany: jest.fn() } })
      .compile();
    const runtimeConfig = app.get(AI_CONFIG);
    expect(runtimeConfig).toMatchObject({ available: true, timeoutMs: 60_000 });
    expect(app.select(AiModule).get(AI_CAPACITY_CONFIG)).toEqual({
      nodeEnv: 'development', demoFlag: 'false', dacnDevFlag: 'true', phase1Flag: 'true', adminDevFlag: 'true', teacherDevFlag: 'true', databaseName: 'dacn', runtimeAvailable: true,
    });
    await app.close();
  });
});
