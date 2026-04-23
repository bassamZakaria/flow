import { useState } from 'react';
import { Upload } from 'lucide-react';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { importApi, ImportResult } from '@/core/api/endpoints/import.api';
import { PageHeader } from '@/ui/layouts/page-header';

const MAX_UPLOAD_MB = 25;
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.json', '.csv'];

function validateFile(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File exceeds ${MAX_UPLOAD_MB} MB limit`;
  }
  const name = file.name.toLowerCase();
  const ok = ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!ok) {
    return 'Only JSON or CSV files are supported';
  }
  return null;
}

export function ImportPage() {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset the input so re-selecting the same file after a validation error re-triggers change.
    e.target.value = '';
    if (!file) return;

    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await importApi.clickup(file);
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <PageHeader breadcrumbs={[{ label: 'Import from ClickUp' }]} />
        <p className="-mt-2 text-sm text-slate-500 dark:text-slate-400">
          Upload a ClickUp JSON export. Re-importing is safe — FlowPilot will update existing entities by their ClickUp ID.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 p-10 text-center dark:border-slate-600 dark:bg-slate-700/50">
          <div>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-600 dark:text-slate-400">
              <Upload size={22} />
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">Select a file</div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              JSON or CSV, up to {MAX_UPLOAD_MB} MB
            </div>
            <label className="mt-3 inline-block">
              <input
                type="file"
                accept=".json,.csv,application/json,text/csv"
                className="hidden"
                onChange={handleUpload}
                disabled={loading}
              />
              <Button size="sm" disabled={loading}>
                {loading ? 'Importing…' : 'Choose file'}
              </Button>
            </label>
          </div>
        </div>

        {error && (
          <div
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
            data-cy="import-error"
          >
            {error}
          </div>
        )}

        {result && (
          <div className="mt-6">
            {result.errors.length > 0 && (
              <div
                className="mb-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-700 dark:bg-red-900/30 dark:text-red-300"
                data-cy="import-partial-failure"
              >
                Completed with {result.errors.length} error{result.errors.length === 1 ? '' : 's'} — see details below
              </div>
            )}
            <div className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Import result</div>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-1">Entity</th>
                  <th className="py-1">Created</th>
                  <th className="py-1">Updated</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(result.counts).map(([entity, counts]) => (
                  <tr key={entity} className="border-t border-slate-100 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                    <td className="py-1 capitalize">{entity}</td>
                    <td className="py-1">{counts.created}</td>
                    <td className="py-1">{counts.updated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {result.errors.length > 0 && (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                <div className="mb-1 font-semibold">Errors ({result.errors.length})</div>
                <ul className="list-disc pl-4">
                  {result.errors.map((err, i) => (
                    <li key={i}>
                      <span className="font-mono">{err.entity}</span>
                      {err.id ? ` [${err.id}]` : ''}: {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
