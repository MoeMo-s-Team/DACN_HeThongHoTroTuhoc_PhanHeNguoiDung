import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeedbackTag, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, ValidateIf, IsEnum, IsISO8601, IsInt, IsObject, IsOptional, IsString, IsNotEmpty, Max, Min, ValidateNested } from 'class-validator';
import { PaginationMetaDto, PaginationQueryDto } from './admin.dto';

export class AdminFeedbackQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) fromDate?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) toDate?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 5 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;

  @ApiPropertyOptional({ enum: FeedbackTag })
  @IsOptional() @IsEnum(FeedbackTag) tag?: FeedbackTag;
}

export class AdminFeedbackAnalysisFilterDto {
  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) fromDate?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) toDate?: string | null;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 5, nullable: true })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number | null;

  @ApiPropertyOptional({ enum: FeedbackTag, nullable: true })
  @IsOptional() @IsEnum(FeedbackTag) tag?: FeedbackTag | null;
}

export class AdminFeedbackAnalysisRequestDto {
  @ApiProperty({ type: () => AdminFeedbackAnalysisFilterDto })
  @IsObject() @ValidateNested() @Type(() => AdminFeedbackAnalysisFilterDto)
  filter!: AdminFeedbackAnalysisFilterDto;
}

export class PriorityEditDto {
  @ApiProperty() @IsInt() @Min(0) index!: number;
  @ApiProperty() @IsString() text!: string;
}

export class RecommendationEditDto {
  @ApiProperty() @IsInt() @Min(0) index!: number;
  @ApiPropertyOptional() @ValidateIf((_, v) => v !== undefined) @IsString() title?: string;
  @ApiPropertyOptional() @ValidateIf((_, v) => v !== undefined) @IsString() description?: string;
}

export class AdminTextEditsDto {
  @ApiPropertyOptional() @ValidateIf((_, v) => v !== undefined) @IsString() summary?: string;
  @ApiPropertyOptional({ type: () => [PriorityEditDto] })
  @ValidateIf((_, v) => v !== undefined) @IsArray() @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PriorityEditDto)
  priorityAreas?: PriorityEditDto[];
  @ApiPropertyOptional({ type: () => [RecommendationEditDto] })
  @ValidateIf((_, v) => v !== undefined) @IsArray() @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => RecommendationEditDto)
  recommendations?: RecommendationEditDto[];
}

export class SaveAdminFeedbackAnalysisDto {
  @ApiPropertyOptional({ type: () => AdminTextEditsDto })
  @ValidateIf((_, v) => v !== undefined) @IsObject() @ValidateNested() @Type(() => AdminTextEditsDto)
  edits?: AdminTextEditsDto;
  @ApiProperty({ type: String })
  @IsString() @IsNotEmpty()
  analysisRef!: string;
}

export class FeedbackTagStatisticsDto {
  @ApiProperty({ type: Number }) AI_PERFORMANCE!: number;
  @ApiProperty({ type: Number }) STUDY_PLAN!: number;
  @ApiProperty({ type: Number }) UI_UX!: number;
  @ApiProperty({ type: Number }) LEARNING_ANALYTICS!: number;
  @ApiProperty({ type: Number }) OTHER!: number;
}

export class FeedbackSenderDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) fullName!: string;
  @ApiProperty({ enum: Role }) role!: Role;
}

export class AdminFeedbackItemDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: () => FeedbackSenderDto }) sender!: FeedbackSenderDto;
  @ApiProperty({ enum: FeedbackTag }) tag!: FeedbackTag;
  @ApiProperty({ type: Number, minimum: 1, maximum: 5 }) rating!: number;
  @ApiProperty({ type: String }) content!: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}

export class AdminFeedbackResponseDto {
  @ApiProperty({ type: () => [AdminFeedbackItemDto] }) items!: AdminFeedbackItemDto[];
  @ApiProperty({ type: () => FeedbackTagStatisticsDto }) tagStatistics!: FeedbackTagStatisticsDto;
  @ApiProperty({ type: () => PaginationMetaDto }) meta!: PaginationMetaDto;
}
