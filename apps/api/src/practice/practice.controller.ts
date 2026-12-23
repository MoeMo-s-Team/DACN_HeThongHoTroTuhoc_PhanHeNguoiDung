import {
  ArgumentsHost,
  Body,
  Catch,
  Controller,
  Delete,
  ExceptionFilter,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth.service';
import { CurrentUser } from '../auth/current-user.decorator';
import { PaginationQueryDto } from '../admin/admin.dto';
import { pdfLimit } from './practice-quiz';
import { PracticeService } from './practice.service';
import { PracticeResourcesService } from './practice-resources.service';
import { PracticeAttemptsService } from './practice-attempts.service';
import {
  CreatePracticeDto,
  PracticeAttemptDto,
  PracticeAttemptListDto,
  PracticeGradeDto,
  PracticeQueryDto,
  PracticeResourceDetailDto,
  PracticeResourcesDto,
  PracticeResourcesQueryDto,
  PracticeScheduleDto,
  PracticeStudentListDto,
  PracticeStudentViewDto,
  PracticeTeacherListDto,
  PracticeTeacherAttemptListDto,
  PracticeTeacherViewDto,
  TeacherPracticeQueryDto,
  PracticeVersionDto,
  PreviewPracticeQuizDto,
  SubmitPracticeQuizDto,
  UpdatePracticeDto,
} from './practice.dto';

@Catch(PayloadTooLargeException)
class PracticeFileLimitFilter implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<{ status(code: number): { json(value: unknown): void } }>()
      .status(413)
      .json({ code: 'FILE_TOO_LARGE', message: 'PDF tối đa 10 MiB.', details: null });
  }
}

function download(file: { content: Uint8Array; filename: string }) {
  return new StreamableFile(Buffer.from(file.content), {
    type: 'application/pdf',
    disposition: `attachment; filename="practice.pdf"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
  });
}

@ApiTags('teacher-practice')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard)
@Controller('teacher/classes/:classId')
export class TeacherPracticeController {
  constructor(
    private readonly practice: PracticeService,
    private readonly resources: PracticeResourcesService,
    private readonly attempts: PracticeAttemptsService,
  ) {}

  @Get('practice-resources')
  @ApiOkResponse({ type: PracticeResourcesDto })
  resourcesList(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Query() query: PracticeResourcesQueryDto,
  ) {
    return this.resources.list(user, classId, query);
  }

  @Get('practice-resources/lessons/:lessonId')
  @ApiOkResponse({ type: PracticeResourceDetailDto })
  resourceDetail(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('lessonId') lessonId: string,
  ) {
    return this.resources.detail(user, classId, lessonId);
  }

  @Post('practice-quiz-preview')
  @HttpCode(200)
  @ApiOkResponse({ type: PracticeGradeDto })
  preview(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Body() body: PreviewPracticeQuizDto,
  ) {
    return this.practice.preview(user, classId, body.customQuiz, body.answers);
  }

  @Get('practice-recommendations')
  @ApiOkResponse({ type: PracticeTeacherListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Query() query: TeacherPracticeQueryDto,
  ) {
    return this.practice.list(user, query, classId);
  }

  @Post('practice-recommendations')
  @ApiCreatedResponse({ type: PracticeTeacherViewDto })
  create(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Body() body: CreatePracticeDto,
  ) {
    return this.practice.create(user, classId, body);
  }

  @Get('practice-recommendations/:id')
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  get(@CurrentUser() user: AuthUser, @Param('classId') classId: string, @Param('id') id: string) {
    return this.practice.get(user, id, classId);
  }

  @Get('practice-recommendations/:id/quiz-attempts')
  @ApiOkResponse({ type: PracticeTeacherAttemptListDto })
  quizHistory(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.attempts.listForTeacher(user, classId, id, query);
  }

  @Patch('practice-recommendations/:id')
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
    @Body() body: UpdatePracticeDto,
  ) {
    return this.practice.update(user, classId, id, body);
  }

  @Post('practice-recommendations/:id/publish')
  @HttpCode(200)
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  publish(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
    @Body() body: PracticeVersionDto,
  ) {
    return this.practice.publish(user, classId, id, body.version);
  }

  @Patch('practice-recommendations/:id/schedule')
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  schedule(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
    @Body() body: PracticeScheduleDto,
  ) {
    return this.practice.schedule(user, classId, id, body);
  }

  @Put('practice-recommendations/:id/attachment')
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseFilters(PracticeFileLimitFilter)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: pdfLimit, files: 1, fields: 0 } }))
  upload(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
    @UploadedFile() file?: { buffer: Buffer; originalname: string },
  ) {
    return this.practice.setAttachment(user, classId, id, file);
  }

  @Delete('practice-recommendations/:id/attachment')
  @ApiOkResponse({ type: PracticeTeacherViewDto })
  removeFile(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
  ) {
    return this.practice.setAttachment(user, classId, id, undefined, true);
  }

  @Get('practice-recommendations/:id/attachment')
  @ApiProduces('application/pdf')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
    @Param('id') id: string,
  ) {
    return download(await this.practice.attachment(user, id, classId));
  }
}

@ApiTags('student-practice')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard)
@Controller('student/practice-recommendations')
export class StudentPracticeController {
  constructor(
    private readonly practice: PracticeService,
    private readonly attempts: PracticeAttemptsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: PracticeStudentListDto })
  list(@CurrentUser() user: AuthUser, @Query() query: PracticeQueryDto) {
    return this.practice.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: PracticeStudentViewDto })
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.practice.get(user, id);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @ApiOkResponse({ type: PracticeStudentViewDto })
  complete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.practice.complete(user, id);
  }

  @Get(':id/attachment')
  @ApiProduces('application/pdf')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return download(await this.practice.attachment(user, id));
  }

  @Post(':id/quiz-attempts')
  @ApiCreatedResponse({ type: PracticeAttemptDto })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: SubmitPracticeQuizDto,
  ) {
    return this.attempts.submit(user, id, body);
  }

  @Get(':id/quiz-attempts')
  @ApiOkResponse({ type: PracticeAttemptListDto })
  history(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.attempts.list(user, id, query);
  }

  @Get(':id/quiz-attempts/:attemptId')
  @ApiOkResponse({ type: PracticeAttemptDto })
  result(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('attemptId') attemptId: string,
  ) {
    return this.attempts.get(user, id, attemptId);
  }
}
