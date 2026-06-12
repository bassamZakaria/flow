import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptions } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsBooleanString,
  IsDate,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { sanitizeHtml, stripControlChars } from './sanitize';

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
  /** When false, skip the default trim+strip-control-chars sanitizer. Default: true. */
  sanitize?: boolean;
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
  const { each, optional, swagger, minLength, maxLength, allowEmpty, sanitize = true } = options;
  const decorators: PropertyDecorator[] = [Type(() => String)];

  if (sanitize) {
    decorators.push(
      Transform(({ value }) => {
        if (value == null) return value;
        const apply = (v: unknown): unknown => {
          if (typeof v !== 'string') return v;
          let cleaned = stripControlChars(v).trim();
          if (maxLength && cleaned.length > maxLength) cleaned = cleaned.slice(0, maxLength);
          return cleaned;
        };
        return Array.isArray(value) ? value.map(apply) : apply(value);
      }),
    );
  }

  decorators.push(IsString({ each }));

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

interface HtmlFieldOptions extends CommonOptions {
  maxLength?: number;
}

/**
 * Rich-text / markdown / comment-body field. Runs the value through a strict
 * HTML sanitizer that drops <script>/<iframe>/event handlers and rewrites any
 * `href`/`src` with a non-http(s)/mailto/tel scheme. Use for descriptions,
 * comments, and other free-form content rendered as HTML.
 */
export function HtmlField(
  options: BaseApiOptions & HtmlFieldOptions = {},
): PropertyDecorator {
  const { optional, swagger, maxLength } = options;
  const decorators: PropertyDecorator[] = [
    Type(() => String),
    Transform(({ value }) => {
      if (typeof value !== 'string') return value;
      let cleaned = sanitizeHtml(value);
      if (maxLength && cleaned.length > maxLength) cleaned = cleaned.slice(0, maxLength);
      return cleaned;
    }),
    IsString(),
  ];
  if (optional) decorators.push(IsOptional());
  if (maxLength) decorators.push(MaxLength(maxLength));
  if (swagger !== false) {
    decorators.push(ApiProperty({ type: String, required: required(options), ...options }));
  }
  return applyDecorators(...decorators);
}

interface UrlFieldOptions extends CommonOptions {
  maxLength?: number;
}

/**
 * HTTP(S) URL field. Strips control chars and rejects schemes other than
 * http/https. Use for fileUrl, externalLink, PR URL, redirect URI, etc.
 */
export function UrlField(
  options: BaseApiOptions & UrlFieldOptions = {},
): PropertyDecorator {
  const { optional, swagger, maxLength } = options;
  const decorators: PropertyDecorator[] = [
    Type(() => String),
    Transform(({ value }) => {
      if (value == null || value === '') return value;
      if (typeof value !== 'string') return value;
      // Strip control chars; let IsUrl below reject the value if scheme is bad.
      return stripControlChars(value).trim();
    }),
    IsString(),
    IsUrl({ require_protocol: true, protocols: ['http', 'https'] }),
  ];
  if (optional) decorators.push(IsOptional());
  if (maxLength) decorators.push(MaxLength(maxLength));
  if (swagger !== false) {
    decorators.push(
      ApiProperty({ type: String, format: 'uri', required: required(options), ...options }),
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

interface UUIDFieldOptions extends CommonOptions {
  arrayMinSize?: number;
  arrayMaxSize?: number;
}

export function UUIDField(
  options: BaseApiOptions & UUIDFieldOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsUUID('4', { each: options.each })];
  if (options.each) decorators.push(IsArray());
  if (typeof options.arrayMinSize === 'number') decorators.push(ArrayMinSize(options.arrayMinSize));
  if (typeof options.arrayMaxSize === 'number') decorators.push(ArrayMaxSize(options.arrayMaxSize));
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

interface EmailFieldOptions extends CommonOptions {
  arrayMinSize?: number;
  arrayMaxSize?: number;
}

export function EmailField(
  options: BaseApiOptions & EmailFieldOptions = {},
): PropertyDecorator {
  const { each, optional, swagger, arrayMinSize, arrayMaxSize } = options;
  const decorators: PropertyDecorator[] = [IsEmail({}, { each })];
  if (each) {
    decorators.push(IsArray());
    decorators.push(Type(() => String));
  }
  if (typeof arrayMinSize === 'number') decorators.push(ArrayMinSize(arrayMinSize));
  if (typeof arrayMaxSize === 'number') decorators.push(ArrayMaxSize(arrayMaxSize));
  if (optional) decorators.push(IsOptional({ each }));
  if (swagger !== false) {
    decorators.push(
      ApiProperty({
        type: each ? 'array' : String,
        items: each ? { type: 'string', format: 'email' } : undefined,
        format: each ? undefined : 'email',
        required: required(options),
        ...options,
      }),
    );
  }
  return applyDecorators(...decorators);
}

/** Query-param boolean field: validates a string is "true" or "false". */
export function BooleanStringField(
  options: BaseApiOptions & CommonOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsBooleanString()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({ type: String, enum: ['true', 'false'], required: required(options), ...options }),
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

interface IsoDateFieldOptions extends CommonOptions {}

/** ISO-8601 date-string field (kept as string, not parsed to Date). */
export function IsoDateField(
  options: BaseApiOptions & IsoDateFieldOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsISO8601()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    decorators.push(
      ApiProperty({ type: String, format: 'date', required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}

interface RegexFieldOptions extends CommonOptions {
  pattern: RegExp;
  maxLength?: number;
  minLength?: number;
}

/** String field that must match `pattern`. Use for slug-like or formatted strings. */
export function RegexField(
  options: Omit<BaseApiOptions, 'pattern'> & RegexFieldOptions,
): PropertyDecorator {
  const { pattern, optional, swagger, minLength, maxLength, ...rest } = options;
  const decorators: PropertyDecorator[] = [IsString(), Matches(pattern)];
  if (optional) decorators.push(IsOptional());
  if (minLength) decorators.push(MinLength(minLength));
  if (maxLength) decorators.push(MaxLength(maxLength));
  if (swagger !== false) {
    decorators.push(
      ApiProperty({
        ...rest,
        type: String,
        required: required(options),
        pattern: pattern.source,
      }),
    );
  }
  return applyDecorators(...decorators);
}

interface IsInFieldOptions<T extends string | number> extends CommonOptions {
  values: readonly T[];
}

/** Field constrained to a fixed set of literal values (string or number). */
export function IsInField<T extends string | number>(
  options: BaseApiOptions & IsInFieldOptions<T>,
): PropertyDecorator {
  const { values, optional, swagger } = options;
  const decorators: PropertyDecorator[] = [IsIn(values as readonly unknown[])];
  if (optional) decorators.push(IsOptional());
  if (swagger !== false) {
    decorators.push(
      ApiProperty({ enum: values as unknown as readonly string[], required: required(options), ...options }),
    );
  }
  return applyDecorators(...decorators);
}

interface NestedFieldOptions extends CommonOptions {
  type: () => unknown;
  isArray?: boolean;
  arrayMinSize?: number;
  arrayMaxSize?: number;
}

/** Nested DTO field (or array of nested DTOs). Validates with ValidateNested + transforms via class-transformer. */
export function NestedField(
  options: BaseApiOptions & NestedFieldOptions,
): PropertyDecorator {
  const { type, optional, swagger, isArray, arrayMinSize, arrayMaxSize } = options;
  const decorators: PropertyDecorator[] = [
    Type(type as () => never),
    ValidateNested({ each: !!isArray }),
  ];
  if (isArray) decorators.push(IsArray());
  if (typeof arrayMinSize === 'number') decorators.push(ArrayMinSize(arrayMinSize));
  if (typeof arrayMaxSize === 'number') decorators.push(ArrayMaxSize(arrayMaxSize));
  if (optional) decorators.push(IsOptional({ each: !!isArray }));
  if (swagger !== false) {
    decorators.push(
      ApiProperty({
        isArray,
        required: required(options),
        ...options,
        type: type as () => unknown,
      }),
    );
  }
  return applyDecorators(...decorators);
}

interface ObjectFieldOptions extends CommonOptions {}

/** Plain JSON object field (no schema validation beyond "is an object"). */
export function ObjectField(
  options: BaseApiOptions & ObjectFieldOptions = {},
): PropertyDecorator {
  const decorators: PropertyDecorator[] = [IsObject()];
  if (options.optional) decorators.push(IsOptional());
  if (options.swagger !== false) {
    const { optional: _o, swagger: _s, each: _e, ...rest } = options;
    decorators.push(
      ApiProperty({ ...rest, type: Object, required: required(options) }),
    );
  }
  return applyDecorators(...decorators);
}
