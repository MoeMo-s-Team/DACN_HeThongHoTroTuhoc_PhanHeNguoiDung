import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString, ValidateNested } from 'class-validator';
import { AssessmentResultViewDto } from './student-dashboard.dto';

export class LessonCourseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class LessonTopicDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: () => LessonCourseDto }) course!: LessonCourseDto;
}

export class LessonQuizAttemptDto {
  @ApiProperty() id!: string;
  @ApiProperty() score!: number;
  @ApiProperty({ format: 'date-time' }) submittedAt!: Date;
}

export class LessonQuizDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: () => LessonQuizAttemptDto, isArray: true }) attempts!: LessonQuizAttemptDto[];
}

export class AttemptLessonDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class LessonSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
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
  @ApiProperty() theoryContent!: string;
  @ApiProperty() exampleContent!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) practiceGuide!: string | null;
  @ApiProperty({ type: () => LessonQuizDto, nullable: true }) quiz!: LessonQuizDto | null;
}

export class QuizOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
}

export class QuizQuestionDto {
  @ApiProperty() id!: string;
  @ApiProperty() prompt!: string;
  @ApiProperty() position!: number;
  @ApiProperty({ type: () => QuizOptionDto, isArray: true }) options!: QuizOptionDto[];
}

export class StudentQuizDto {
  @ApiProperty() id!: string;
  @ApiProperty() lessonId!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: () => QuizQuestionDto, isArray: true }) questions!: QuizQuestionDto[];
}

export class QuizAnswerDto {
  @ApiProperty() @IsString() questionId!: string;
  @ApiProperty() @IsString() optionId!: string;
}

export class SubmitQuizAttemptDto {
  @ApiProperty({ type: () => QuizAnswerDto, isArray: true })
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => QuizAnswerDto)
  answers!: QuizAnswerDto[];
}

export class QuizReviewItemDto {
  @ApiProperty() questionId!: string;
  @ApiProperty() prompt!: string;
  @ApiProperty() selectedOptionId!: string;
  @ApiProperty() selectedOptionLabel!: string;
  @ApiProperty() correctOptionId!: string;
  @ApiProperty() correctOptionLabel!: string;
  @ApiProperty() isCorrect!: boolean;
  @ApiProperty() explanation!: string;
}

export class QuizAttemptResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() totalQuestions!: number;
  @ApiProperty() correctAnswers!: number;
  @ApiProperty() score!: number;
  @ApiProperty({ format: 'date-time' }) submittedAt!: Date;
  @ApiProperty({ type: () => QuizReviewItemDto, isArray: true }) review!: QuizReviewItemDto[];
  @ApiProperty({ type: () => AssessmentResultViewDto }) topicMastery!: AssessmentResultViewDto;
}

export class QuizAttemptDetailDto extends QuizAttemptResultDto {
  @ApiProperty({ type: () => AttemptLessonDto }) lesson!: AttemptLessonDto;
  @ApiProperty() quizTitle!: string;
}
