import { applyDecorators, Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { FeedbackTag } from '@prisma/client';
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiInternalServerErrorResponse, ApiNotFoundResponse, ApiOkResponse, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse, ApiUnprocessableEntityResponse } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth.service';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiErrorResponseDto } from '../common/api-error-response.dto';
import { AdminDashboardResponseDto, AdminUsersQueryDto, AdminUsersResponseDto, AdminUserStatusResponseDto, PaginationQueryDto, UpdateUserStatusDto } from './admin.dto';
import { AdminService } from './admin.service';
import { AdminFeedbackAnalysisRequestDto, AdminFeedbackQueryDto, AdminFeedbackResponseDto, SaveAdminFeedbackAnalysisDto } from './admin-feedback.dto';
import { AdminFeedbackService } from './admin-feedback.service';
import { AdminHistoryService } from './admin-history.service';
import { AdminFeedbackAnalysisResponseDto, AdminHistoryDetailDto, AdminHistoryResponseDto, SaveAdminFeedbackAnalysisResponseDto } from './admin-history.dto';

// Explicit transport metadata also works when the generator uses tsx without design:paramtypes.
function ApiPaginationQuery() {
  return applyDecorators(
    ApiQuery({ name: 'page', required: false, schema: { type: 'integer', default: 1, minimum: 1 } }),
    ApiQuery({ name: 'limit', required: false, schema: { type: 'integer', default: 20, minimum: 1, maximum: 100 } }),
  );
}

@ApiTags('admin')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard)
@ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
@ApiForbiddenResponse({ type: ApiErrorResponseDto })
@ApiInternalServerErrorResponse({ type: ApiErrorResponseDto })
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly feedback: AdminFeedbackService, private readonly history: AdminHistoryService) {}

  @Get('dashboard')
  @ApiOkResponse({ type: AdminDashboardResponseDto })
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.admin.getDashboard(user);
  }

  @Get('users')
  @ApiPaginationQuery()
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiOkResponse({ type: AdminUsersResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  listUsers(@CurrentUser() user: AuthUser, @Query() query: AdminUsersQueryDto) {
    return this.admin.listUsers(user, query);
  }

  @Patch('users/:userId/status')
  @ApiParam({ name: 'userId', type: String })
  @ApiBody({ type: UpdateUserStatusDto })
  @ApiOkResponse({ type: AdminUserStatusResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto, description: 'SELF_DISABLE_NOT_ALLOWED' })
  updateUserStatus(@CurrentUser() user: AuthUser, @Param('userId') userId: string, @Body() input: UpdateUserStatusDto) {
    return this.admin.updateUserStatus(user, userId, input);
  }

  @Get('feedback')
  @ApiPaginationQuery()
  @ApiQuery({ name: 'fromDate', required: false, type: String, format: 'date-time' })
  @ApiQuery({ name: 'toDate', required: false, type: String, format: 'date-time' })
  @ApiQuery({ name: 'rating', required: false, schema: { type: 'integer', minimum: 1, maximum: 5 } })
  @ApiQuery({ name: 'tag', required: false, enum: FeedbackTag })
  @ApiOkResponse({ type: AdminFeedbackResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  listFeedback(@CurrentUser() user: AuthUser, @Query() query: AdminFeedbackQueryDto) {
    return this.feedback.listFeedback(user, query);
  }

  @Post('feedback/analysis')
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: AdminFeedbackAnalysisRequestDto })
  @ApiOkResponse({ type: AdminFeedbackAnalysisResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponseDto, description: 'INSUFFICIENT_DATA or AI_INPUT_TOO_LARGE' })
  analyzeFeedback(@CurrentUser() user: AuthUser, @Body() request: AdminFeedbackAnalysisRequestDto) {
    return this.feedback.analyze(user, request);
  }

  @Post('feedback/analyses')
  @ApiBody({ type: SaveAdminFeedbackAnalysisDto })
  @ApiCreatedResponse({ type: SaveAdminFeedbackAnalysisResponseDto })
  @ApiOkResponse({ type: SaveAdminFeedbackAnalysisResponseDto, description: 'Idempotent replay' })
  @ApiConflictResponse({ type: ApiErrorResponseDto, description: 'CONTEXT_INVALID_OR_EXPIRED or CONTEXT_ALREADY_CONSUMED' })
  async saveAnalysis(@CurrentUser() user: AuthUser, @Body() request: SaveAdminFeedbackAnalysisDto, @Res() response: { status(code: number): { json(body: unknown): void }; setHeader(name: string, value: string): void }) {
    const result = await this.feedback.saveAnalysis(user, request);
    if (!result.replayed) response.setHeader('Location', `/api/v1/admin/feedback/analyses/${result.id}`);
    response.status(result.replayed ? HttpStatus.OK : HttpStatus.CREATED).json(result);
  }

  @Get('feedback/analyses')
  @ApiPaginationQuery()
  @ApiOkResponse({ type: AdminHistoryResponseDto })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  listAnalyses(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.history.listAnalyses(user, query);
  }

  @Get('feedback/analyses/:analysisId')
  @ApiParam({ name: 'analysisId', type: String })
  @ApiOkResponse({ type: AdminHistoryDetailDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  getAnalysis(@CurrentUser() user: AuthUser, @Param('analysisId') analysisId: string) {
    return this.history.getAnalysis(user, analysisId);
  }
}
