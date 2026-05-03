export type ReportShape = 'table' | 'series' | 'kanban' | 'summary';
export type ReportCategory = 'flow' | 'cycle' | 'people' | 'delivery';
export type ReportColumnType = 'string' | 'number' | 'date' | 'duration' | 'badge' | 'user';

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export interface ReportSeriesPoint {
  x: string | number;
  y: number;
}

export interface ReportSeries {
  name: string;
  points: ReportSeriesPoint[];
}

export interface ReportResult {
  key: string;
  generatedAt: string;
  params: Record<string, unknown>;
  shape: ReportShape;
  columns?: ReportColumn[];
  rows?: Array<Record<string, unknown>>;
  series?: ReportSeries[];
  summary?: Record<string, number | string>;
  meta?: { totalCount?: number; durationMs: number; truncated?: boolean };
}

export interface ReportDefinition {
  key: string;
  name: string;
  description: string;
  category: ReportCategory;
  defaultView: ReportShape;
  paramsSchema: Record<string, unknown>;
  defaultParams: Record<string, unknown>;
}

export interface SavedReport {
  uuid: string;
  workspaceId: number;
  ownerId: number | null;
  key: string;
  name: string;
  params: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
