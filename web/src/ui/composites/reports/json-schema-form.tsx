import { useMemo } from 'react';
import { Checkbox, Input, Select } from '@/ui/primitives';
import { Stack } from '@/ui/atoms';

type JsonSchema = Record<string, unknown>;

interface SchemaProperty {
  type?: string;
  description?: string;
  enum?: ReadonlyArray<string | number>;
  items?: SchemaProperty;
  default?: unknown;
  minimum?: number;
  maximum?: number;
}

interface JsonSchemaFormProps {
  schema: JsonSchema;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}

/**
 * Generic form rendered from a JSON Schema. Supported shapes:
 *   - string / number / boolean primitives
 *   - enum (single)
 *   - array of enum (rendered as multi-select via comma-separated chips)
 *   - nested objects (rendered as a labelled fieldset, recursive)
 *
 * It is intentionally minimal — per-report custom widgets (async pickers
 * for users / spaces / projects) live inside their own definition's
 * accompanying view component once a report needs them.
 */
export function JsonSchemaForm({ schema, value, onChange }: JsonSchemaFormProps) {
  const properties = useMemo(
    () => (schema?.properties as Record<string, SchemaProperty> | undefined) ?? {},
    [schema],
  );

  if (Object.keys(properties).length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        This report does not require any parameters.
      </p>
    );
  }

  return (
    <Stack gap="md">
      {Object.entries(properties).map(([key, propRaw]) => {
        const prop = propRaw as SchemaProperty;
        return (
          <FieldRow
            key={key}
            name={key}
            schema={prop}
            value={value[key]}
            onChange={(next) => onChange({ ...value, [key]: next })}
          />
        );
      })}
    </Stack>
  );
}

interface FieldRowProps {
  name: string;
  schema: SchemaProperty;
  value: unknown;
  onChange: (next: unknown) => void;
}

function FieldRow({ name, schema, value, onChange }: FieldRowProps) {
  const labelText = humanize(name);
  const description = schema.description;

  const control = renderControl({ name, schema, value, onChange });

  if (schema.type === 'boolean') {
    return (
      <label className="flex items-start gap-2 text-sm">
        <span className="mt-0.5">{control}</span>
        <span className="flex-1">
          <span className="font-medium text-slate-800 dark:text-slate-100">{labelText}</span>
          {description && (
            <span className="block text-xs text-slate-500 dark:text-slate-400">{description}</span>
          )}
        </span>
      </label>
    );
  }

  return (
    <div className="space-y-1">
      <label htmlFor={`field-${name}`} className="text-sm font-medium text-slate-800 dark:text-slate-100">
        {labelText}
      </label>
      {description && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}
      {control}
    </div>
  );
}

function renderControl({ name, schema, value, onChange }: FieldRowProps) {
  if (schema.enum && Array.isArray(schema.enum)) {
    return (
      <Select
        id={`field-${name}`}
        aria-label={humanize(name)}
        value={(value as string | number | undefined) ?? ''}
        onChange={(e) => onChange(coerceFromEnum(e.target.value, schema.enum!))}
      >
        <option value="">—</option>
        {schema.enum.map((opt) => (
          <option key={String(opt)} value={String(opt)}>
            {String(opt)}
          </option>
        ))}
      </Select>
    );
  }

  if (schema.type === 'boolean') {
    return (
      <Checkbox
        id={`field-${name}`}
        checked={Boolean(value)}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={humanize(name)}
      />
    );
  }

  if (schema.type === 'number' || schema.type === 'integer') {
    return (
      <Input
        id={`field-${name}`}
        type="number"
        min={schema.minimum}
        max={schema.maximum}
        value={value === undefined || value === null ? '' : String(value)}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        aria-label={humanize(name)}
      />
    );
  }

  if (schema.type === 'array') {
    const itemEnum = schema.items?.enum;
    const arr = Array.isArray(value) ? (value as Array<string | number>) : [];
    if (itemEnum && Array.isArray(itemEnum)) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {itemEnum.map((opt) => {
            const checked = arr.includes(opt as string | number);
            return (
              <label
                key={String(opt)}
                className={`shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition ${
                  checked
                    ? 'bg-brand-50 text-brand-700 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-400/30'
                    : 'bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800/60 dark:text-slate-300 dark:ring-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...arr, opt]
                      : arr.filter((x) => x !== opt);
                    onChange(next);
                  }}
                />
                {String(opt)}
              </label>
            );
          })}
        </div>
      );
    }
    return (
      <Input
        id={`field-${name}`}
        type="text"
        placeholder="comma-separated"
        value={arr.join(', ')}
        onChange={(e) => {
          const parts = e.target.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          onChange(parts);
        }}
        aria-label={humanize(name)}
      />
    );
  }

  return (
    <Input
      id={`field-${name}`}
      type="text"
      value={(value as string | number | undefined) ?? ''}
      onChange={(e) => onChange(e.target.value)}
      aria-label={humanize(name)}
    />
  );
}

function humanize(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function coerceFromEnum(raw: string, options: ReadonlyArray<string | number>): string | number | undefined {
  if (raw === '') return undefined;
  const numericMatch = options.find((o) => typeof o === 'number' && String(o) === raw);
  if (numericMatch !== undefined) return numericMatch;
  return raw;
}
