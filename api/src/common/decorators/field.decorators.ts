import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptions } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

type BaseApiOptions = Omit<ApiPropertyOptions, 'type' | 'required'>;

interface CommonOptions {
  optional?: boolean;
  swagger?: boolean;
  each?: boolean;
}

interface StringFieldOptions extends CommonOptions {
  minLength?: number;
  maxLength?: number;
  allowEmpty?: boolean;
}

interface NumberFieldOptions extends CommonOptions {
  min?: number;
  max?: number;
  int?: boolean;
}

function required(options?: CommonOptions): boolean {
  return options?.optional !== true;
}

export function StringField(
  options: BaseApiOptions & StringFieldOptions = {},
): PropertyDecorator {
  const { each, optional, swagger, minLength, maxLength, allowEmpty } = options;
  const decorators: PropertyDecorator[] = [Type(() => String), IsString({ each })];

  if (each) decorators.push(IsArray());
  if (optional) decorators.push(IsOptional({ each }));
  if (!optional && !allowEmpty) decorators.push(IsNotEmpty());
  if (minLength) decorators.push(MinLength(minLength, { each }));
  if (maxLength) decorators.push(MaxLength(maxLength, { each }));

  if (swagger !== false) {
    decorators.push(
      ApiProperty({
        type: each ? 'array' : String,
        items: each ? { type: 'string' } : undefined,
        required: required(options),
        ...options,
      }),
    );
  }
  return applyDecorators(...decorators);
}

export function NumberField(
  options: BaseApiOptions & NumberFieldOptions = {},
): PropertyDecorator {
  const { each, int, min, max, optional, swagger } = options;
  const decorators: PropertyDecorator[] = [Type(() => Number)];

  if (each) decorators.push(IsArray());
  if (int) {
    decorators.push(IsInt({ each }));
  } else {
    decorators.push(IsNumber({}, { each }));
  }
  if (typeof min === 'number') decorators.push(Min(min, { each }));
  if (typeof max === 'number') decorators.push(Max(max, { each }));
  if (optional) decorators.push(IsOptional({ each }));

  if (swagger !== false) {
    decorators.push(
      ApiProperty({ type: Number, required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}

export function BooleanField(
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsBoolean()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({ type: Boolean, required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}

export function EnumField<T extends object>(
  getEnum: () => T,
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const enumValue = getEnum();
  const decorators: PropertyDecorator[] = [IsEnum(enumValue, { each: options.each })];
  if (options.optional) decorators.push(IsOptional({ each: options.each }));
  if (options.each) decorators.push(IsArray());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({
        enum: enumValue,
        isArray: options.each,
        required: required(options),
        ...options,
      }),
    );
  }
  return applyDecorators(...decorators);
}

export function UUIDField(
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsUUID('4', { each: options.each })];
  if (options.each) decorators.push(IsArray());
  if (options.optional) decorators.push(IsOptional({ each: options.each }));
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({
        type: options.each ? 'array' : String,
        items: options.each ? { type: 'string', format: 'uuid' } : undefined,
        format: options.each ? undefined : 'uuid',
        required: required(options),
        ...options,
      }),
    );
  }
  return applyDecorators(...decorators);
}

export function EmailField(
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsEmail()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({ type: String, format: 'email', required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}

export function DateField(
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [Type(() => Date), IsDate()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({ type: String, format: 'date-time', required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}
