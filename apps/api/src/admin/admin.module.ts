import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminFeedbackService } from './admin-feedback.service';
import { AdminHistoryService } from './admin-history.service';

@Module({ imports: [AuthModule, PrismaModule, AiModule], controllers: [AdminController], providers: [AdminService, AdminFeedbackService, AdminHistoryService] })
export class AdminModule {}
