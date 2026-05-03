import type { ComponentType } from 'react';
import type { ReportResult } from '@/core/types/reports';

export type ReportViewComponent = ComponentType<{ result: ReportResult }>;

const registry = new Map<string, ReportViewComponent>();

export function registerReportView(key: string, component: ReportViewComponent): void {
  registry.set(key, component);
}

export function getReportView(key: string): ReportViewComponent | undefined {
  return registry.get(key);
}
