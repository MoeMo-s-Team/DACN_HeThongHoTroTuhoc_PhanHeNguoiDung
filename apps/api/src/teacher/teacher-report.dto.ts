import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class SaveTeacherReportDto {
  @ApiProperty({ type: String, minLength: 1 })
  @IsString()
  @IsNotEmpty()
  analysisRef!: string;
}

export class SaveTeacherReportResponseDto {
  @ApiProperty({ type: Boolean })
  replayed!: boolean;

  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  classId!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;
}
