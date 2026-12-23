import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationMetaDto, PaginationQueryDto } from '../admin/admin.dto';

export const quizModes = ['NONE', 'LESSON', 'CUSTOM'] as const;
export const authoringQuizModes = ['NONE', 'CUSTOM'] as const;
export const practiceStatuses = ['DRAFT', 'READY', 'PUBLISHED'] as const;

export class PracticeOptionDto {
  @ApiProperty({ enum: ['A', 'B', 'C', 'D'] }) @IsIn(['A', 'B', 'C', 'D']) id!: string;
  @ApiProperty() @IsString() @MaxLength(1000) text!: string;
}
export class PracticeQuestionDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) id!: string;
  @ApiProperty({ enum: ['SINGLE', 'MULTIPLE'] }) @IsIn(['SINGLE', 'MULTIPLE']) type!:
    | 'SINGLE'
    | 'MULTIPLE';
  @ApiProperty() @IsString() @MaxLength(2000) prompt!: string;
  @ApiProperty({ type: [PracticeOptionDto] })
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => PracticeOptionDto)
  options!: PracticeOptionDto[];
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  correctOptionIds!: string[];
  @ApiProperty() @IsString() @MaxLength(3000) explanation!: string;
}
export class PracticeQuizDto {
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  @ApiProperty({ type: [PracticeQuestionDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PracticeQuestionDto)
  questions!: PracticeQuestionDto[];
}
export class PracticeStudentQuestionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['SINGLE', 'MULTIPLE'] }) type!: 'SINGLE' | 'MULTIPLE';
  @ApiProperty() prompt!: string;
  @ApiProperty({ type: [PracticeOptionDto] }) options!: PracticeOptionDto[];
}
export class PracticeStudentQuizDto {
  @ApiProperty() title!: string;
  @ApiProperty({ type: [PracticeStudentQuestionDto] }) questions!: PracticeStudentQuestionDto[];
}
export class PracticeAnswerDto {
  @ApiProperty() @IsString() @MaxLength(100) questionId!: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  optionIds!: string[];
}
export class PracticeContentDto {
  @ApiProperty() @IsUUID() studentId!: string;
  @ApiProperty() @IsUUID() topicId!: string;
  @ApiPropertyOptional({ type: String, nullable: true, enum: [null], description: 'Retired lesson link; only null or omission is accepted.' }) @IsOptional() @IsIn([null]) lessonId?:
    | string
    | null;
  @ApiPropertyOptional({ type: String, nullable: true, enum: [null], description: 'Retired lesson quiz link; only null or omission is accepted.' }) @IsOptional() @IsIn([null]) selectedQuizId?:
    | string
    | null;
  @ApiProperty() @IsString() @MaxLength(200) title!: string;
  @ApiProperty() @IsString() @MaxLength(10000) instructions!: string;
  @ApiProperty({ enum: authoringQuizModes }) @IsIn(authoringQuizModes) quizMode!: 'NONE' | 'CUSTOM';
  @ApiPropertyOptional({ type: PracticeQuizDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PracticeQuizDto)
  customQuiz?: PracticeQuizDto;
  @ApiProperty({ minimum: 1, maximum: 10080 })
  @IsInt()
  @Min(1)
  @Max(10080)
  expectedMinutes!: number;
  @ApiProperty({ type: String, format: 'date' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsUUID() sourceReportId?:
    | string
    | null;
  @ApiPropertyOptional({ type: Number, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  recommendationIndex?: number | null;
}
export class CreatePracticeDto extends PracticeContentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) requestId!: string;
}
export class PracticeVersionDto {
  @ApiProperty() @IsInt() @Min(0) version!: number;
}
export class UpdatePracticeDto extends PartialType(PracticeContentDto) {
  @ApiProperty() @IsInt() @Min(0) version!: number;
  @ApiPropertyOptional({ enum: ['DRAFT', 'READY'] })
  @IsOptional()
  @IsIn(['DRAFT', 'READY'])
  status?: 'DRAFT' | 'READY';
}
export class PracticeScheduleDto extends PracticeVersionDto {
  @ApiProperty() @IsInt() @Min(1) @Max(10080) expectedMinutes!: number;
  @ApiProperty({ type: String, format: 'date' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  targetDate!: string;
}
export class PracticeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() studentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() topicId?: string;
  @ApiPropertyOptional({ enum: practiceStatuses })
  @IsOptional()
  @IsIn(practiceStatuses)
  status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) q?: string;
}
export const practiceFollowUps = ['AWAITING_CONFIRMATION', 'CUSTOM_NOT_ATTEMPTED', 'CONFIRMED'] as const;
export type PracticeFollowUp = (typeof practiceFollowUps)[number];
export class TeacherPracticeQueryDto extends PracticeQueryDto {
  @ApiPropertyOptional({ enum: practiceFollowUps })
  @IsOptional()
  @IsIn(practiceFollowUps)
  followUp?: PracticeFollowUp;
}
export class PracticeResourcesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() topicId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  hasQuiz?: string;
}
export class SubmitPracticeQuizDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) requestId!: string;
  @ApiProperty({ type: [PracticeAnswerDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PracticeAnswerDto)
  answers!: PracticeAnswerDto[];
}
export class PreviewPracticeQuizDto {
  @ApiProperty({ type: PracticeQuizDto })
  @ValidateNested()
  @Type(() => PracticeQuizDto)
  customQuiz!: PracticeQuizDto;
  @ApiProperty({ type: [PracticeAnswerDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PracticeAnswerDto)
  answers!: PracticeAnswerDto[];
}
export class PracticeNamedDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}
export class PracticePersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() fullName!: string;
}
export class PracticeTopicDto extends PracticeNamedDto {
  @ApiProperty({ type: PracticeNamedDto }) course!: PracticeNamedDto;
}
export class PracticeAttachmentDto {
  @ApiProperty() filename!: string;
  @ApiProperty() size!: number;
}
export class PracticeViewDto {
  @ApiProperty() id!: string;
  @ApiProperty() classId!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty() topicId!: string;
  @ApiProperty({ type: String, nullable: true }) lessonId!: string | null;
  @ApiProperty({ type: String, nullable: true }) selectedQuizId!: string | null;
  @ApiProperty() title!: string;
  @ApiProperty() instructions!: string;
  @ApiProperty() expectedMinutes!: number;
  @ApiProperty({ type: String, format: 'date' }) targetDate!: string;
  @ApiProperty({ enum: quizModes }) quizMode!: string;
  @ApiProperty({ enum: practiceStatuses }) status!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) publishedAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) completedAt!: string | null;
  @ApiProperty({ type: PracticePersonDto }) teacher!: PracticePersonDto;
  @ApiProperty({ type: PracticePersonDto }) student!: PracticePersonDto;
  @ApiProperty({ type: PracticeTopicDto }) topic!: PracticeTopicDto;
  @ApiProperty({ type: PracticeAttachmentDto, nullable: true })
  attachment!: PracticeAttachmentDto | null;
  @ApiProperty({ type: Number, nullable: true }) latestScore!: number | null;
}
export class PracticeTeacherViewDto extends PracticeViewDto {
  @ApiProperty({ type: PracticeQuizDto }) customQuiz!: PracticeQuizDto;
  @ApiProperty({ type: String, nullable: true }) sourceReportId!: string | null;
  @ApiProperty({ type: Number, nullable: true }) recommendationIndex!: number | null;
}
export class PracticeStudentViewDto extends PracticeViewDto {
  @ApiProperty({ type: PracticeStudentQuizDto, nullable: true })
  customQuiz!: PracticeStudentQuizDto | null;
}
export class PracticeTeacherListDto {
  @ApiProperty({ type: [PracticeTeacherViewDto] }) items!: PracticeTeacherViewDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
export class PracticeStudentListDto {
  @ApiProperty({ type: [PracticeStudentViewDto] }) items!: PracticeStudentViewDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
export class PracticeReviewDto extends PracticeStudentQuestionDto {
  @ApiProperty({ type: [String] }) selectedOptionIds!: string[];
  @ApiProperty({ type: [String] }) correctOptionIds!: string[];
  @ApiProperty() isCorrect!: boolean;
  @ApiProperty() explanation!: string;
}
export class PracticeGradeDto {
  @ApiProperty() score!: number;
  @ApiProperty() correctAnswers!: number;
  @ApiProperty() totalQuestions!: number;
  @ApiProperty({ type: [PracticeReviewDto] }) review!: PracticeReviewDto[];
}
export class PracticeAttemptDto extends PracticeGradeDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, format: 'date-time' }) submittedAt!: string;
}
export class PracticeAttemptListDto {
  @ApiProperty({ type: [PracticeAttemptDto] }) items!: PracticeAttemptDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
export class PracticeTeacherAttemptDto {
  @ApiProperty() id!: string;
  @ApiProperty({ type: Number, minimum: 1 }) attemptNumber!: number;
  @ApiProperty({ type: String, format: 'date-time' }) submittedAt!: string;
  @ApiProperty({ type: Number }) score!: number;
  @ApiProperty({ type: Number }) correctAnswers!: number;
  @ApiProperty({ type: Number }) totalQuestions!: number;
}
export class PracticeTeacherAttemptListDto {
  @ApiProperty({ type: [PracticeTeacherAttemptDto] }) items!: PracticeTeacherAttemptDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
export class PracticeResourceQuizDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() questionCount!: number;
}
export class PracticeResourceDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: Number, nullable: true }) expectedMinutes!: number | null;
  @ApiProperty({ type: PracticeTopicDto }) topic!: PracticeTopicDto;
  @ApiProperty({ type: PracticeResourceQuizDto, nullable: true })
  quiz!: PracticeResourceQuizDto | null;
}
export class PracticeResourceDetailDto extends PracticeResourceDto {
  @ApiProperty() theoryContent!: string;
  @ApiProperty() exampleContent!: string;
  @ApiProperty({ type: String, nullable: true }) practiceGuide!: string | null;
}
export class PracticeResourcesDto {
  @ApiProperty({ type: [PracticeTopicDto] }) topics!: PracticeTopicDto[];
  @ApiProperty({ type: [PracticeResourceDto] }) items!: PracticeResourceDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
