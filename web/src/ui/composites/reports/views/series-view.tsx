import { useMemo } from 'react';
import { Card, EmptyState } from '@/ui/primitives';
import { Stack } from '@/ui/atoms';
import type { ReportResult, ReportSeries } from '@/core/types/reports';

interface SeriesViewProps {
  result: ReportResult;
}

const SERIES_COLORS = ['#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2'];

export function SeriesView({ result }: SeriesViewProps) {
  const series = result.series ?? [];
  const summary = result.summary;

  const { paths, axisLabels, max, width, height } = useMemo(
    () => buildChart(series),
    [series],
  );

  if (series.length === 0 || series.every((s) => s.points.length === 0)) {
    return (
      <EmptyState
        title="No data in range"
        description="Try a wider date range or remove filters."
      />
    );
  }

  return (
    <Stack gap="lg">
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(summary).map(([key, value]) => (
            <Card key={key} className="p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {humanize(key)}
              </p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                {String(value)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4">
        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="block w-full"
            style={{ height: 280 }}
            role="img"
            aria-label="Report time series chart"
          >
            <line
              x1={40}
              y1={height - 24}
              x2={width - 8}
              y2={height - 24}
              stroke="currentColor"
              strokeOpacity={0.15}
            />
            {[0.25, 0.5, 0.75, 1].map((p) => {
              const y = (height - 24) * (1 - p) + 8;
              return (
                <g key={p}>
                  <line
                    x1={40}
                    y1={y}
                    x2={width - 8}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.06}
                  />
                  <text
                    x={36}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="currentColor"
                    opacity={0.6}
                  >
                    {Math.round(max * p)}
                  </text>
                </g>
              );
            })}
            {axisLabels.map((label, i) => {
              if (axisLabels.length > 12 && i % Math.ceil(axisLabels.length / 12) !== 0) {
                return null;
              }
              const x = 40 + ((width - 48) * i) / Math.max(1, axisLabels.length - 1);
              return (
                <text
                  key={`${label}-${i}`}
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize={10}
                  fill="currentColor"
                  opacity={0.6}
                >
                  {label}
                </text>
              );
            })}
            {paths.map((p, i) => (
              <path
                key={p.name}
                d={p.d}
                fill="none"
                stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                strokeWidth={2}
              />
            ))}
          </svg>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {series.map((s, i) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }}
              />
              <span className="text-slate-700 dark:text-slate-200">{s.name}</span>
            </span>
          ))}
        </div>
      </Card>
    </Stack>
  );
}

interface ChartLayout {
  paths: Array<{ name: string; d: string }>;
  axisLabels: string[];
  max: number;
  width: number;
  height: number;
}

function buildChart(series: ReportSeries[]): ChartLayout {
  const width = 720;
  const height = 280;
  const allXs = new Set<string>();
  for (const s of series) {
    for (const p of s.points) allXs.add(String(p.x));
  }
  const sortedXs = Array.from(allXs).sort();
  const max = Math.max(
    1,
    ...series.flatMap((s) => s.points.map((p) => p.y)),
  );

  const xIndex = new Map(sortedXs.map((x, i) => [x, i] as const));
  const innerW = width - 48;
  const innerH = height - 32;
  const stepX = sortedXs.length <= 1 ? 0 : innerW / (sortedXs.length - 1);

  const paths = series.map((s) => {
    if (s.points.length === 0) return { name: s.name, d: '' };
    const sorted = [...s.points].sort((a, b) => String(a.x).localeCompare(String(b.x)));
    const segments: string[] = [];
    sorted.forEach((p, i) => {
      const idx = xIndex.get(String(p.x)) ?? 0;
      const x = 40 + idx * stepX;
      const y = 8 + innerH * (1 - p.y / max);
      segments.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    });
    return { name: s.name, d: segments.join(' ') };
  });

  return { paths, axisLabels: sortedXs, max, width, height };
}

function humanize(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}
