import { ApiProperty } from '@nestjs/swagger';

export class TeacherAnalysisWeakTopicDto {
  @ApiProperty({ type: String }) topicId!: string;
  @ApiProperty({ type: String }) topicName!: string;
  @ApiProperty({ type: String }) reason!: string;
}
export class TeacherAnalysisProgressIssueDto {
  @ApiProperty({ type: String }) studentId!: string;
  @ApiProperty({ type: String }) description!: string;
}
export class TeacherAnalysisAttentionGroupDto {
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: [String] }) studentIds!: string[];
  @ApiProperty({ type: String }) description!: string;
}
export class TeacherAnalysisRecommendationDto {
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String }) description!: string;
}
export class TeacherAnalysisResultDto {
  @ApiProperty({ type: String }) summary!: string;
  @ApiProperty({ type: [TeacherAnalysisWeakTopicDto] }) weakTopics!: TeacherAnalysisWeakTopicDto[];
  @ApiProperty({ type: [TeacherAnalysisProgressIssueDto] }) progressIssues!: TeacherAnalysisProgressIssueDto[];
  @ApiProperty({ type: [TeacherAnalysisAttentionGroupDto] }) attentionGroups!: TeacherAnalysisAttentionGroupDto[];
  @ApiProperty({ type: [TeacherAnalysisRecommendationDto] }) recommendations!: TeacherAnalysisRecommendationDto[];
}
export class TeacherAnalysisResponseDto {
  @ApiProperty({ type: String }) analysisRef!: string;
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ type: TeacherAnalysisResultDto }) result!: TeacherAnalysisResultDto;
}
