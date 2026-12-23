import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PracticeService } from './practice.service';
import { PracticeResourcesService } from './practice-resources.service';
import { PracticeAttemptsService } from './practice-attempts.service';
import { StudentPracticeController, TeacherPracticeController } from './practice.controller';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [TeacherPracticeController, StudentPracticeController],
  providers: [PracticeService, PracticeResourcesService, PracticeAttemptsService],
})
export class PracticeModule {}
