import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TeacherController } from './teacher.controller';
import { TeacherService } from './teacher.service';
import { TeacherHistoryService } from './teacher-history.service';
import { TeacherAnalysisService } from './teacher-analysis.service';
import { TeacherReportService } from './teacher-report.service';

@Module({
  imports: [AuthModule, PrismaModule, AiModule],
  controllers: [TeacherController],
  providers: [TeacherService, TeacherHistoryService, TeacherAnalysisService, TeacherReportService],
  exports: [TeacherService, TeacherHistoryService, TeacherAnalysisService],
})
export class TeacherModule {}
