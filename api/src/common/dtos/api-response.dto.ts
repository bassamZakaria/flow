import { ApiProperty } from '@nestjs/swagger';
import { ErrorCode } from '../enums/error-code.enum';

export class ApiErrorDto {
  @ApiProperty({ enum: ErrorCode })
  code!: ErrorCode;

  @ApiProperty()
  message!: string;

  @ApiProperty({ required: false, type: Object })
  details?: unknown;
}

export class ApiMetaDto {
  @ApiProperty({ required: false })
  page?: number;

  @ApiProperty({ required: false })
  pageSize?: number;

  @ApiProperty({ required: false })
  total?: number;
}

export class ApiResponseDto<T> {
  @ApiProperty()
  success!: boolean;

  @ApiProperty({ required: false })
  data?: T;

  @ApiProperty({ required: false, type: () => ApiErrorDto })
  error?: ApiErrorDto;

  @ApiProperty({ required: false, type: () => ApiMetaDto })
  meta?: ApiMetaDto;

  static ok<T>(data: T, meta?: ApiMetaDto): ApiResponseDto<T> {
    const res = new ApiResponseDto<T>();
    res.success = true;
    res.data = data;
    if (meta) res.meta = meta;
    return res;
  }

  static fail(error: ApiErrorDto): ApiResponseDto<never> {
    const res = new ApiResponseDto<never>();
    res.success = false;
    res.error = error;
    return res;
  }
}
