import { ApiProperty } from '@nestjs/swagger';

export class TeacherAnalysisWeakTopicDto {
  @ApiProperty() topicId!: string;
  @ApiProperty() topicName!: string;
  @ApiProperty() reason!: string;
}
export class TeacherAnalysisProgressIssueDto {
  @ApiProperty() studentId!: string;
  @ApiProperty() description!: string;
}
export class TeacherAnalysisAttentionGroupDto {
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) studentIds!: string[];
  @ApiProperty() description!: string;
}
export class TeacherAnalysisRecommendationDto {
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
}
export class TeacherAnalysisResultDto {
  @ApiProperty() summary!: string;
  @ApiProperty({ type: [TeacherAnalysisWeakTopicDto] }) weakTopics!: TeacherAnalysisWeakTopicDto[];
  @ApiProperty({ type: [TeacherAnalysisProgressIssueDto] }) progressIssues!: TeacherAnalysisProgressIssueDto[];
  @ApiProperty({ type: [TeacherAnalysisAttentionGroupDto] }) attentionGroups!: TeacherAnalysisAttentionGroupDto[];
  @ApiProperty({ type: [TeacherAnalysisRecommendationDto] }) recommendations!: TeacherAnalysisRecommendationDto[];
}
export class TeacherAnalysisResponseDto {
  @ApiProperty() analysisRef!: string;
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: TeacherAnalysisResultDto }) result!: TeacherAnalysisResultDto;
}
