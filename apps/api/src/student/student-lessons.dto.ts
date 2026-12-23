import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import { AssessmentResultViewDto } from './student-dashboard.dto';

export class LessonCourseDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class LessonTopicDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: () => LessonCourseDto }) course!: LessonCourseDto;
}

export class LessonQuizAttemptDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: Number }) score!: number;
  @ApiProperty({ type: String, format: 'date-time' }) submittedAt!: Date;
}

export class LessonQuizDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: () => LessonQuizAttemptDto, isArray: true }) attempts!: LessonQuizAttemptDto[];
}

export class AttemptLessonDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) title!: string;
}

export class LessonSummaryDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String }) description!: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) expectedMinutes!: number | null;
  @ApiProperty({ type: () => LessonTopicDto }) topic!: LessonTopicDto;
  @ApiProperty({ type: String, nullable: true }) quizId!: string | null;
  @ApiProperty({ enum: ['NOT_STARTED', 'COMPLETED'] }) status!: 'NOT_STARTED' | 'COMPLETED';
  @ApiProperty({ type: Number, nullable: true }) lastScore!: number | null;
}

export class StudentLessonsResponseDto {
  @ApiProperty({ type: () => LessonSummaryDto, isArray: true }) items!: LessonSummaryDto[];
}

export class StudentLessonDetailDto extends LessonSummaryDto {
  @ApiProperty({ type: String }) theoryContent!: string;
  @ApiProperty({ type: String }) exampleContent!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) practiceGuide!: string | null;
  @ApiProperty({ type: () => LessonQuizDto, nullable: true }) quiz!: LessonQuizDto | null;
}

export class QuizOptionDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) label!: string;
}

export class QuizQuestionDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) prompt!: string;
  @ApiProperty({ type: Number }) position!: number;
  @ApiProperty({ type: () => QuizOptionDto, isArray: true }) options!: QuizOptionDto[];
}

export class StudentQuizDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) lessonId!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: () => QuizQuestionDto, isArray: true }) questions!: QuizQuestionDto[];
}

export class QuizAnswerDto {
  @ApiProperty({ type: String }) @IsString() questionId!: string;
  @ApiProperty({ type: String }) @IsString() optionId!: string;
}

export class SubmitQuizAttemptDto {
  @ApiProperty({ type: () => QuizAnswerDto, isArray: true })
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => QuizAnswerDto)
  answers!: QuizAnswerDto[];
}

export class QuizReviewItemDto {
  @ApiProperty({ type: String }) questionId!: string;
  @ApiProperty({ type: String }) prompt!: string;
  @ApiProperty({ type: String }) selectedOptionId!: string;
  @ApiProperty({ type: String }) selectedOptionLabel!: string;
  @ApiProperty({ type: String }) correctOptionId!: string;
  @ApiProperty({ type: String }) correctOptionLabel!: string;
  @ApiProperty({ type: Boolean }) isCorrect!: boolean;
  @ApiProperty({ type: String }) explanation!: string;
}

export class QuizAttemptResultDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: Number }) totalQuestions!: number;
  @ApiProperty({ type: Number }) correctAnswers!: number;
  @ApiProperty({ type: Number }) score!: number;
  @ApiProperty({ type: String, format: 'date-time' }) submittedAt!: Date;
  @ApiProperty({ type: () => QuizReviewItemDto, isArray: true }) review!: QuizReviewItemDto[];
  @ApiProperty({ type: () => AssessmentResultViewDto }) topicMastery!: AssessmentResultViewDto;
}

export class QuizAttemptDetailDto extends QuizAttemptResultDto {
  @ApiProperty({ type: () => AttemptLessonDto }) lesson!: AttemptLessonDto;
  @ApiProperty({ type: String }) quizTitle!: string;
}

export class StudentQuizAttemptHistoryQueryDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional() @IsString()
  lessonId?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional() @IsDateString() @Matches(/T.*Z$/)
  submittedFrom?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional() @IsDateString() @Matches(/T.*Z$/)
  submittedTo?: string;

  @ApiPropertyOptional({ enum: ['GOOD', 'NEEDS_REINFORCEMENT', 'PRIORITY'] })
  @IsOptional() @IsIn(['GOOD', 'NEEDS_REINFORCEMENT', 'PRIORITY'])
  classification?: 'GOOD' | 'NEEDS_REINFORCEMENT' | 'PRIORITY';
}

export class StudentQuizAttemptHistoryItemDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) lessonId!: string;
  @ApiProperty({ type: String }) lessonTitle!: string;
  @ApiProperty({ type: Number }) attemptNumber!: number;
  @ApiProperty({ type: Number }) score!: number;
  @ApiProperty({ type: String, format: 'date-time' }) submittedAt!: Date;
  @ApiProperty({ enum: ['GOOD', 'NEEDS_REINFORCEMENT', 'PRIORITY'] })
  classification!: 'GOOD' | 'NEEDS_REINFORCEMENT' | 'PRIORITY';
}

export class StudentQuizAttemptHistoryLessonDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) title!: string;
}

export class StudentQuizAttemptHistoryResponseDto {
  @ApiProperty({ type: () => StudentQuizAttemptHistoryItemDto, isArray: true })
  items!: StudentQuizAttemptHistoryItemDto[];

  @ApiProperty({ type: () => StudentQuizAttemptHistoryLessonDto, isArray: true })
  lessons!: StudentQuizAttemptHistoryLessonDto[];
}
