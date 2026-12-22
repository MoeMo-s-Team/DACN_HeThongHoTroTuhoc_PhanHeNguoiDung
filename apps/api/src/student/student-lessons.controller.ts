import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/api-error-response.dto';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser } from '../auth/auth.service';
import { StudentLessonsService } from './student-lessons.service';
import { QuizAttemptDetailDto, QuizAttemptResultDto, StudentLessonDetailDto, StudentLessonsResponseDto, StudentQuizAttemptHistoryQueryDto, StudentQuizAttemptHistoryResponseDto, StudentQuizDto, SubmitQuizAttemptDto } from './student-lessons.dto';

@ApiTags('student')
@Controller('student')
@UseGuards(AuthGuard)
@ApiBearerAuth('bearerAuth')
@ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
export class StudentLessonsController {
  constructor(private readonly lessons: StudentLessonsService) {}

  @Get('lessons')
  @ApiOkResponse({ type: StudentLessonsResponseDto })
  list(@CurrentUser() user: AuthUser) { return this.lessons.list(user); }

  @Get('lessons/:lessonId')
  @ApiOkResponse({ type: StudentLessonDetailDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  lesson(@CurrentUser() user: AuthUser, @Param('lessonId') lessonId: string) { return this.lessons.lesson(user, lessonId); }

  @Get('lessons/:lessonId/quiz')
  @ApiOkResponse({ type: StudentQuizDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  quiz(@CurrentUser() user: AuthUser, @Param('lessonId') lessonId: string) { return this.lessons.quiz(user, lessonId); }

  @Post('quizzes/:quizId/attempts')
  @ApiCreatedResponse({ type: QuizAttemptResultDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  submit(@CurrentUser() user: AuthUser, @Param('quizId') quizId: string, @Body() input: SubmitQuizAttemptDto) {
    return this.lessons.submit(user, quizId, input.answers);
  }

  @Get('quiz-attempts')
  @ApiOkResponse({ type: StudentQuizAttemptHistoryResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  quizHistory(@CurrentUser() user: AuthUser, @Query() filters: StudentQuizAttemptHistoryQueryDto) {
    return this.lessons.quizHistory(user, filters);
  }

  @Get('quiz-attempts/:attemptId')
  @ApiOkResponse({ type: QuizAttemptDetailDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  attempt(@CurrentUser() user: AuthUser, @Param('attemptId') attemptId: string) { return this.lessons.attempt(user, attemptId); }
}
