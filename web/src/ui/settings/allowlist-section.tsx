import { useState } from 'react';
import { Button } from '@/ui/primitives/button';
import { Input } from '@/ui/primitives/input';
import {
  useAllowlist,
  useAddAllowlistDomain,
  useRemoveAllowlistDomain,
} from '@/core/hooks/use-allowlists';
import type { AllowlistResourceType } from '@/core/types/allowlist';

interface Props {
  resourceType: AllowlistResourceType;
  resourceUuid: string;
  canEdit: boolean;
}

export function AllowlistSection({ resourceType, resourceUuid, canEdit }: Props) {
  const { data, isLoading } = useAllowlist(resourceType, resourceUuid);
  const add = useAddAllowlistDomain(resourceType, resourceUuid);
  const remove = useRemoveAllowlistDomain(resourceType, resourceUuid);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const normalized = draft.trim().toLowerCase();
    if (!normalized) return;
    setError(null);
    try {
      await add.mutateAsync(normalized);
      setDraft('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add domain';
      setError(message);
    }
  };

  const domains = data?.domains ?? [];
  const lowerType = resourceType.toLowerCase();

  return (
    <section className="space-y-3">
      <header className="space-y-1">
        <h3 className="text-sm font-medium">Domain allowlist</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {domains.length === 0
            ? `No domain restriction — all workspace members can access this ${lowerType}.`
            : `Only members with email on these domains can see this ${lowerType}.`}
        </p>
      </header>

      {isLoading ? (
        <div className="h-8 w-full animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
      ) : domains.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {domains.map(d => (
            <span
              key={d.uuid}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-700 shrink-0 dark:bg-blue-950/30 dark:text-blue-300"
            >
              <span className="truncate max-w-[200px]">@{d.domain}</span>
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remove ${d.domain}`}
                  className="text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200"
                  onClick={() => remove.mutate(d.uuid)}
                  disabled={remove.isPending}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      ) : null}

      {canEdit && (
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="example.com"
            aria-label="Add domain"
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void submit();
              }
            }}
            className="min-w-0 flex-1"
          />
          <Button
            onClick={() => void submit()}
            disabled={add.isPending || !draft.trim()}
            className="whitespace-nowrap shrink-0"
          >
            Add
          </Button>
        </div>
      )}

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}
